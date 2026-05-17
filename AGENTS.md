# Motoparts — Backend (NestJS)

E-commerce de repuestos de moto en Colombia. Este documento es tu contexto completo para el backend. Léelo de arriba a abajo antes de escribir cualquier código.

## Contexto del proyecto

El frontend (Next.js) ya está construido y funcionando con mock data. Este backend es el que va a alimentar ese frontend con datos reales. El frontend hace requests REST a este backend. No hay GraphQL.

El MVP no incluye autenticación de usuarios — las compras son guest checkout. El email del comprador es el identificador del pedido.

## Stack obligatorio

- **NestJS** con TypeScript estricto
- **PostgreSQL** como base de datos principal
- **Prisma** como ORM (no TypeORM)
- **Redis** para cache y rate limiting
- **BullMQ** para colas (emails, webhooks)
- **Wompi** para pagos (PSE, Nequi, tarjetas, contraentrega)
- **Resend** para emails transaccionales
- **pnpm** como package manager
- **Docker + Docker Compose** para desarrollo local

## Arquitectura: Monolito Modular Estricto

### Regla fundamental
Los módulos NO se importan entre sí directamente. Se comunican ÚNICAMENTE a través del `EventBus` interno o interfaces públicas explícitas. Cada módulo es una "caja negra" con una API pública definida.

### Estructura de carpetas

```
src/
├── modules/
│   ├── catalog/
│   │   ├── application/
│   │   │   ├── catalog.service.ts
│   │   │   └── use-cases/
│   │   ├── domain/
│   │   │   ├── product.entity.ts
│   │   │   └── value-objects/
│   │   ├── infrastructure/
│   │   │   └── catalog.repository.ts
│   │   ├── interface/
│   │   │   ├── catalog.controller.ts
│   │   │   └── dto/
│   │   └── catalog.module.ts
│   ├── orders/
│   ├── payments/
│   ├── inventory/
│   ├── customers/
│   ├── notifications/
│   └── admin/
├── shared/
│   ├── events/
│   │   ├── event-bus.ts
│   │   └── events.ts         # Todos los eventos del sistema
│   ├── filters/
│   │   └── http-exception.filter.ts
│   ├── guards/
│   │   └── api-key.guard.ts  # Para endpoints de admin
│   ├── interceptors/
│   │   └── logging.interceptor.ts
│   ├── pipes/
│   │   └── validation.pipe.ts
│   ├── decorators/
│   └── utils/
│       └── format.ts
├── config/
│   ├── app.config.ts
│   ├── database.config.ts
│   └── wompi.config.ts
├── prisma/
│   └── schema.prisma
├── app.module.ts
└── main.ts
```

### Reglas de módulos

Cada módulo tiene EXACTAMENTE esta estructura interna:
- `application/` — servicios y casos de uso (lógica de negocio)
- `domain/` — entidades y value objects (sin dependencias de NestJS ni Prisma)
- `infrastructure/` — repositorios con Prisma, clientes externos
- `interface/` — controllers y DTOs
- `*.module.ts` — wiring del módulo

Un módulo NUNCA importa el service de otro módulo. Si necesita algo de otro módulo, usa el EventBus o define una interfaz pública.

## Event Bus

```typescript
// src/shared/events/event-bus.ts
// Implementación con EventEmitter2 (instalar: pnpm add eventemitter2)

// Eventos del sistema — todos los eventos van aquí:
export const EVENTS = {
  ORDER_CREATED: 'order.created',
  ORDER_PAID: 'order.paid',
  ORDER_CANCELLED: 'order.cancelled',
  PAYMENT_CONFIRMED: 'payment.confirmed',
  PAYMENT_FAILED: 'payment.failed',
  INVENTORY_RESERVED: 'inventory.reserved',
  INVENTORY_RELEASED: 'inventory.released',
  INVENTORY_LOW_STOCK: 'inventory.low_stock',
  NOTIFICATION_SEND_EMAIL: 'notification.send_email',
} as const
```

Flujo de eventos del checkout:
```
POST /orders/checkout
  → OrdersService.createOrder()
  → emit ORDER_CREATED
    → InventoryService.reserveStock() [escucha ORDER_CREATED]
    → NotificationsService.sendOrderConfirmation() [escucha ORDER_CREATED]
  → WompiService.initiatePayment()
  → retorna { orderId, paymentUrl }

POST /payments/webhook/wompi (Wompi llama este endpoint)
  → PaymentsService.handleWebhook()
  → Validar firma HMAC
  → emit PAYMENT_CONFIRMED o PAYMENT_FAILED
    → OrdersService.markAsPaid() [escucha PAYMENT_CONFIRMED]
    → InventoryService.confirmReservation() [escucha PAYMENT_CONFIRMED]
    → NotificationsService.sendPaymentConfirmation() [escucha PAYMENT_CONFIRMED]
    → InventoryService.releaseReservation() [escucha PAYMENT_FAILED]
    → NotificationsService.sendPaymentFailed() [escucha PAYMENT_FAILED]
```

## Schema de Prisma

```prisma
// prisma/schema.prisma

generator client {
  provider = "prisma-client-js"
}

datasource db {
  provider = "postgresql"
  url      = env("DATABASE_URL")
}

// ─── CATÁLOGO ───────────────────────────────────────────────

model Category {
  id          String    @id @default(cuid())
  slug        String    @unique
  name        String
  description String?
  imageUrl    String?
  sortOrder   Int       @default(0)
  products    Product[]
  createdAt   DateTime  @default(now())
  updatedAt   DateTime  @updatedAt

  @@map("categories")
}

model Brand {
  id        String    @id @default(cuid())
  slug      String    @unique
  name      String
  logoUrl   String?
  products  Product[]
  createdAt DateTime  @default(now())
  updatedAt DateTime  @updatedAt

  @@map("brands")
}

model Product {
  id          String           @id @default(cuid())
  slug        String           @unique
  name        String
  description String?
  sku         String           @unique
  categoryId  String
  brandId     String
  images      String[]
  specs       Json             @default("{}")
  isActive    Boolean          @default(true)
  isFeatured  Boolean          @default(false)
  category    Category         @relation(fields: [categoryId], references: [id])
  brand       Brand            @relation(fields: [brandId], references: [id])
  variants    ProductVariant[]
  fitments    VehicleFitment[]
  orderItems  OrderItem[]
  createdAt   DateTime         @default(now())
  updatedAt   DateTime         @updatedAt

  @@map("products")
}

model ProductVariant {
  id          String      @id @default(cuid())
  productId   String
  name        String      // "Original", "Alterno Brembo", "Genérico"
  productType ProductType
  price       Int         // en centavos COP (ej: 8900000 = $89.000)
  compareAt   Int?        // precio tachado opcional
  sku         String      @unique
  isActive    Boolean     @default(true)
  product     Product     @relation(fields: [productId], references: [id])
  stock       Stock?
  orderItems  OrderItem[]
  createdAt   DateTime    @default(now())
  updatedAt   DateTime    @updatedAt

  @@map("product_variants")
}

enum ProductType {
  ORIGINAL
  ALTERNO
  GENERICO
}

model VehicleFitment {
  id        String   @id @default(cuid())
  productId String
  brand     String   // "Yamaha"
  model     String   // "FZ 2.0"
  yearFrom  Int      // 2018
  yearTo    Int      // 2024
  notes     String?
  product   Product  @relation(fields: [productId], references: [id])
  createdAt DateTime @default(now())

  @@index([brand, model, yearFrom, yearTo])
  @@map("vehicle_fitments")
}

// ─── INVENTARIO ─────────────────────────────────────────────

model Stock {
  id        String   @id @default(cuid())
  variantId String   @unique
  quantity  Int      @default(0)
  reserved  Int      @default(0)  // cantidad reservada (pendiente de pago)
  lowStock  Int      @default(5)  // umbral de "pocas unidades"
  variant   ProductVariant @relation(fields: [variantId], references: [id])
  updatedAt DateTime @updatedAt

  @@map("stock")
}

model InventoryReservation {
  id        String   @id @default(cuid())
  variantId String
  orderId   String
  quantity  Int
  expiresAt DateTime // now() + 15 minutos
  status    ReservationStatus @default(PENDING)
  createdAt DateTime @default(now())

  @@index([orderId])
  @@index([expiresAt])
  @@map("inventory_reservations")
}

enum ReservationStatus {
  PENDING
  CONFIRMED
  RELEASED
  EXPIRED
}

// ─── PEDIDOS ────────────────────────────────────────────────

model Order {
  id              String      @id @default(cuid())
  orderNumber     String      @unique // MP-XXXXXXXX
  email           String      // identificador principal (guest checkout)
  status          OrderStatus @default(PENDING)
  subtotal        Int         // en centavos
  shippingCost    Int         @default(1200000) // $12.000
  discount        Int         @default(0)
  total           Int
  couponCode      String?
  shippingAddress Json        // { nombre, apellido, direccion, ciudad, departamento, celular }
  notes           String?
  items           OrderItem[]
  payment         Payment?
  createdAt       DateTime    @default(now())
  updatedAt       DateTime    @updatedAt

  @@index([email])
  @@index([status])
  @@map("orders")
}

enum OrderStatus {
  PENDING          // creada, esperando pago
  PAYMENT_PENDING  // en proceso de pago
  PAID             // pago confirmado
  PREPARING        // en preparación
  SHIPPED          // enviada
  DELIVERED        // entregada
  CANCELLED        // cancelada
  REFUNDED         // reembolsada
}

model OrderItem {
  id        String         @id @default(cuid())
  orderId   String
  productId String
  variantId String
  name      String         // snapshot del nombre al momento de compra
  variant   String         // snapshot del nombre de variante
  price     Int            // snapshot del precio al momento de compra
  quantity  Int
  subtotal  Int
  order     Order          @relation(fields: [orderId], references: [id])
  product   Product        @relation(fields: [productId], references: [id])
  productVariant ProductVariant @relation(fields: [variantId], references: [id])

  @@map("order_items")
}

// ─── PAGOS ──────────────────────────────────────────────────

model Payment {
  id              String        @id @default(cuid())
  orderId         String        @unique
  wompiId         String?       @unique // ID de transacción en Wompi
  method          PaymentMethod
  status          PaymentStatus @default(PENDING)
  amount          Int
  currency        String        @default("COP")
  idempotencyKey  String        @unique // UUID generado en frontend
  wompiReference  String?       // referencia que Wompi devuelve
  wompiData       Json?         // respuesta completa de Wompi
  paidAt          DateTime?
  order           Order         @relation(fields: [orderId], references: [id])
  createdAt       DateTime      @default(now())
  updatedAt       DateTime      @updatedAt

  @@map("payments")
}

enum PaymentMethod {
  CARD
  NEQUI
  PSE
  CASH_ON_DELIVERY
}

enum PaymentStatus {
  PENDING
  PROCESSING
  APPROVED
  DECLINED
  VOIDED
  ERROR
}

// ─── CUPONES ────────────────────────────────────────────────

model Coupon {
  id          String      @id @default(cuid())
  code        String      @unique
  type        CouponType
  value       Int         // porcentaje o monto fijo en centavos
  minOrder    Int?        // monto mínimo de pedido para aplicar
  maxUses     Int?
  usedCount   Int         @default(0)
  expiresAt   DateTime?
  isActive    Boolean     @default(true)
  createdAt   DateTime    @default(now())

  @@map("coupons")
}

enum CouponType {
  PERCENTAGE
  FIXED_AMOUNT
}
```

## Variables de entorno

```env
# .env
NODE_ENV=development
PORT=3001

# Base de datos
DATABASE_URL=postgresql://postgres:postgres@localhost:5432/motoparts

# Redis
REDIS_URL=redis://localhost:6379

# Wompi
WOMPI_PUBLIC_KEY=pub_test_xxxxx
WOMPI_PRIVATE_KEY=prv_test_xxxxx
WOMPI_EVENTS_SECRET=xxxxx        # Para validar webhooks
WOMPI_INTEGRITY_SECRET=xxxxx     # Para generar firma de integridad

# Resend (emails)
RESEND_API_KEY=re_xxxxx
RESEND_FROM=pedidos@motoparts.co

# App
FRONTEND_URL=http://localhost:3000
API_KEY=xxxxx                    # Para endpoints de admin

# Cors
CORS_ORIGINS=http://localhost:3000
```

## Contratos de API

### Catálogo

```
GET  /api/products
     ?page=1&limit=20
     ?category=motor
     ?brand=yamaha
     ?vehicleBrand=Yamaha&vehicleModel=FZ%202.0&vehicleYear=2022
     ?featured=true
     ?search=pastilla freno
     ?sort=price_asc|price_desc|newest
     ?minPrice=0&maxPrice=500000
     ?type=ORIGINAL|ALTERNO|GENERICO

GET  /api/products/:slug
GET  /api/categories
GET  /api/brands
GET  /api/vehicles/brands
GET  /api/vehicles/models?brand=Yamaha
GET  /api/vehicles/years?brand=Yamaha&model=FZ%202.0
```

### Pedidos

```
POST /api/orders/checkout
     body: {
       items: [{ variantId, quantity }],
       email: string,
       shippingAddress: { nombre, apellido, direccion, ciudad, departamento, celular },
       paymentMethod: 'CARD' | 'NEQUI' | 'PSE' | 'CASH_ON_DELIVERY',
       couponCode?: string,
       idempotencyKey: string,  // UUID del frontend — CRÍTICO para no duplicar pedidos
       // Para tarjeta:
       cardToken?: string,      // token de Wompi
       installments?: number,
       // Para Nequi:
       nequiPhone?: string,
       // Para PSE:
       pseBankCode?: string,
       psePersonType?: 'NATURAL' | 'JURIDICA',
     }
     response: {
       orderId: string,
       orderNumber: string,
       paymentUrl?: string,     // para PSE/Nequi
       status: 'PENDING' | 'PAYMENT_PENDING'
     }

GET  /api/orders/:orderNumber?email=xxx
     // Consulta pública por número de orden + email (sin auth)
```

### Pagos

```
POST /api/payments/webhook/wompi
     // Wompi llama este endpoint
     // Header: x-wompi-signature (HMAC-SHA256)
     // Validar firma antes de procesar

POST /api/payments/validate-coupon
     body: { code: string, subtotal: number }
     response: { valid: boolean, discount: number, type: string }
```

## Módulos — Responsabilidades

### `catalog` module
- CRUD de productos, categorías, marcas
- Búsqueda por texto con `tsvector` de PostgreSQL
- Filtrado por compatibilidad vehicular
- Cache de catálogo en Redis (TTL: 1 hora)
- Invalidar cache cuando se actualiza un producto

### `inventory` module
- Manejo de stock disponible y reservado
- Al recibir `ORDER_CREATED`: reservar stock por 15 minutos
- Al recibir `PAYMENT_CONFIRMED`: confirmar reserva (descontar permanentemente)
- Al recibir `PAYMENT_FAILED` o `ORDER_CANCELLED`: liberar reserva
- Job en BullMQ que corre cada 5 minutos para liberar reservas expiradas
- Emite `INVENTORY_LOW_STOCK` cuando stock disponible < lowStock threshold

### `orders` module
- Crear orden con número MP-XXXXXXXX (formato: MP- + 8 chars random uppercase)
- Verificar idempotencyKey — si ya existe una orden con esa key, retornar la existente sin crear duplicado
- Validar que los items existan y tengan stock
- Calcular subtotal, descuento, envío y total
- Emite `ORDER_CREATED` con todos los detalles
- Escucha `PAYMENT_CONFIRMED` → actualiza status a PAID
- Escucha `PAYMENT_FAILED` → actualiza status a CANCELLED

### `payments` module
- Integración con Wompi API
- Para tarjeta: tokenizar y procesar directamente
- Para PSE/Nequi: generar URL de pago y redirigir
- Para contraentrega: confirmar pedido directamente sin pago online
- Webhook: validar firma HMAC-SHA256 con el events_secret de Wompi
- Emite `PAYMENT_CONFIRMED` o `PAYMENT_FAILED`
- NUNCA procesar un webhook sin validar la firma

### `notifications` module
- Escucha `ORDER_CREATED` → email de confirmación con resumen del pedido
- Escucha `PAYMENT_CONFIRMED` → email de pago confirmado con número de seguimiento
- Escucha `PAYMENT_FAILED` → email de pago fallido con link para reintentar
- Escucha `INVENTORY_LOW_STOCK` → email al admin
- Usa Resend para enviar emails
- Templates en HTML simple (no React Email por ahora — lo simplificamos)

### `admin` module
- Endpoints protegidos con API key (header `x-api-key`)
- CRUD de productos, categorías, marcas
- Ver y actualizar estado de pedidos
- Ver stock y hacer ajustes manuales
- Estadísticas básicas (pedidos del día, ingresos, productos más vendidos)

## Convenciones de código

### Naming
- Archivos: `kebab-case.ts`
- Clases: `PascalCase`
- Métodos y variables: `camelCase`
- Constantes: `SCREAMING_SNAKE_CASE`
- Tablas en DB: `snake_case` (configurado en Prisma con `@@map`)

### DTOs
- Siempre usar `class-validator` + `class-transformer`
- Nunca pasar datos sin validar a los servicios
- Separar DTOs de request y response

```typescript
// Ejemplo de DTO
import { IsEmail, IsString, IsUUID, MinLength } from 'class-validator'

export class CreateOrderDto {
  @IsEmail()
  email: string

  @IsUUID()
  idempotencyKey: string

  @IsString()
  @MinLength(1)
  paymentMethod: string
  // ...
}
```

### Precios
- **SIEMPRE en centavos** internamente. $89.000 COP = `8900000`
- Solo convertir a formato legible en la response al frontend
- Nunca usar `float` para precios — siempre `Int` en Prisma

### Errores
- Usar `HttpException` de NestJS con mensajes descriptivos
- El filtro global de excepciones (`http-exception.filter.ts`) estandariza las respuestas de error
- Formato de error estándar:
```json
{
  "statusCode": 400,
  "message": "El producto no tiene stock suficiente",
  "error": "Bad Request",
  "timestamp": "2024-01-01T00:00:00.000Z",
  "path": "/api/orders/checkout"
}
```

### Logging
- Usar el Logger de NestJS (`@nestjs/common`)
- Log de cada request con duración (interceptor de logging)
- Log de cada evento del EventBus
- Nunca loguear datos sensibles (tarjetas, contraseñas)

## Docker Compose para desarrollo

```yaml
# docker-compose.yml
version: '3.8'
services:
  postgres:
    image: postgres:16-alpine
    environment:
      POSTGRES_DB: motoparts
      POSTGRES_USER: postgres
      POSTGRES_PASSWORD: postgres
    ports:
      - '5432:5432'
    volumes:
      - postgres_data:/var/lib/postgresql/data

  redis:
    image: redis:7-alpine
    ports:
      - '6379:6379'

volumes:
  postgres_data:
```

## Setup inicial — pasos exactos

```bash
# 1. Crear proyecto NestJS
pnpm add -g @nestjs/cli
nest new . --package-manager pnpm --skip-git

# 2. Instalar dependencias core
pnpm add @nestjs/config @nestjs/throttler
pnpm add @prisma/client prisma
pnpm add eventemitter2 @nestjs/event-emitter
pnpm add bullmq @nestjs/bullmq
pnpm add ioredis
pnpm add class-validator class-transformer
pnpm add bcryptjs
pnpm add @types/bcryptjs -D
pnpm add crypto-js
pnpm add resend
pnpm add axios

# 3. Inicializar Prisma
pnpm prisma init

# 4. Instalar dev dependencies
pnpm add -D @types/node typescript ts-node

# 5. Crear docker-compose.yml y levantar DB
docker-compose up -d

# 6. Correr migraciones
pnpm prisma migrate dev --name init

# 7. Generar cliente de Prisma
pnpm prisma generate
```

## Plan de implementación por fases

Sigue este orden estricto. Confirma con el usuario al terminar cada fase.

### Fase 0 — Setup base
- Inicializar NestJS con los pasos de arriba
- Configurar `docker-compose.yml`
- Crear `prisma/schema.prisma` con el schema completo
- Correr migración inicial
- Configurar `app.module.ts` con ConfigModule, ThrottlerModule, EventEmitterModule
- Configurar `main.ts`: ValidationPipe global, CORS, prefix `/api`, puerto 3001
- Crear `shared/events/event-bus.ts` y `shared/events/events.ts`
- Crear `shared/filters/http-exception.filter.ts`
- Crear `shared/interceptors/logging.interceptor.ts`
- Crear módulo de Prisma como servicio compartido (`src/prisma/prisma.service.ts`)
- Verificar que `pnpm start:dev` corre sin errores

### Fase 1 — Catálogo
- Módulo `catalog` completo
- Endpoints: GET /products, GET /products/:slug, GET /categories, GET /brands
- Filtros por categoría, marca, compatibilidad vehicular, precio, tipo
- Búsqueda básica por nombre (ILIKE por ahora, Meilisearch es post-MVP)
- Seed data: 4 categorías, 7 marcas, 20 productos con variantes y fitments
- Cache en Redis para el listado de productos (TTL 1h)

### Fase 2 — Inventario
- Módulo `inventory`
- Escuchar `ORDER_CREATED` → reservar stock
- Escuchar `PAYMENT_CONFIRMED` → confirmar reserva
- Escuchar `PAYMENT_FAILED` → liberar reserva
- Job de BullMQ para limpiar reservas expiradas cada 5 minutos

### Fase 3 — Pedidos
- Módulo `orders`
- POST /orders/checkout — crear orden con validación de idempotencia
- GET /orders/:orderNumber?email=xxx — consulta pública
- Validar stock antes de crear
- Emitir `ORDER_CREATED`

### Fase 4 — Pagos
- Módulo `payments`
- Integración con Wompi sandbox
- POST /payments/webhook/wompi con validación de firma HMAC
- POST /payments/validate-coupon
- Flujo de contraentrega (confirma directamente)

### Fase 5 — Notificaciones
- Módulo `notifications`
- Templates de email en HTML para confirmación, pago, fallo
- Integración con Resend

### Fase 6 — Admin
- Módulo `admin`
- CRUD de productos con API key
- Ver pedidos y actualizar estado
- Estadísticas básicas

## Reglas de trabajo con Claude Code

- Trabaja en ramas: `feat/setup`, `feat/catalog`, `feat/inventory`, etc.
- Commits en inglés con Conventional Commits
- `pnpm build` debe pasar antes de cada commit
- NO instales librerías fuera de las listadas sin preguntarme
- Si una decisión arquitectónica no está en este doc, pregunta antes de asumir
- Cada fase termina con un resumen de endpoints creados y espera OK antes de mergear
- Para probar endpoints usa los ejemplos de curl que incluirás en tu resumen

## Importante sobre Wompi

Para el MVP usamos Wompi en modo sandbox (test). Las llaves de test las consigues en wompi.com/developers sin necesidad de empresa registrada. Para producción sí se necesita empresa con NIT.

Flujo de pago con tarjeta en Wompi sandbox:
1. Frontend tokeniza la tarjeta con el widget de Wompi (nunca llega el número al backend)
2. Frontend envía el token al backend en el checkout
3. Backend llama a Wompi API con el token
4. Wompi procesa y llama al webhook
5. Backend valida la firma del webhook y actualiza el pedido

Tarjetas de prueba Wompi:
- Visa aprobada: 4111 1111 1111 1111
- Mastercard declinada: 5204 2300 8000 0017

## Empieza ahora

Comienza con la Fase 0. Cuando termines, muéstrame:
- Output de `pnpm start:dev` (debe decir "Application is running on port 3001")
- El schema.prisma creado
- La estructura de carpetas

Espera confirmación antes de pasar a Fase 1.