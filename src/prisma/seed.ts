import 'dotenv/config'
import { PrismaClient } from '@prisma/client'
import { PrismaPg } from '@prisma/adapter-pg'
import { Pool } from 'pg'

const pool = new Pool({ connectionString: process.env.DATABASE_URL })
const adapter = new PrismaPg(pool)
const prisma = new PrismaClient({ adapter })

async function main() {
  console.log('🌱 Seeding database...')

  // ── Categories ──────────────────────────────────────────────────────────────
  const categories = await Promise.all([
    prisma.category.upsert({
      where: { slug: 'motor' },
      update: {},
      create: { slug: 'motor', name: 'Motor', description: 'Repuestos del motor y transmisión', sortOrder: 1 },
    }),
    prisma.category.upsert({
      where: { slug: 'frenos' },
      update: {},
      create: { slug: 'frenos', name: 'Frenos', description: 'Sistema de frenos y componentes', sortOrder: 2 },
    }),
    prisma.category.upsert({
      where: { slug: 'llantas' },
      update: {},
      create: { slug: 'llantas', name: 'Llantas', description: 'Llantas y neumáticos para moto', sortOrder: 3 },
    }),
    prisma.category.upsert({
      where: { slug: 'electrico' },
      update: {},
      create: { slug: 'electrico', name: 'Eléctrico', description: 'Sistema eléctrico y accesorios', sortOrder: 4 },
    }),
  ])
  console.log(`  ✓ ${categories.length} categorías`)

  // ── Brands ───────────────────────────────────────────────────────────────────
  const brands = await Promise.all([
    prisma.brand.upsert({ where: { slug: 'bajaj' },   update: {}, create: { slug: 'bajaj',    name: 'Bajaj' } }),
    prisma.brand.upsert({ where: { slug: 'honda' },   update: {}, create: { slug: 'honda',    name: 'Honda' } }),
    prisma.brand.upsert({ where: { slug: 'kawasaki'},  update: {}, create: { slug: 'kawasaki', name: 'Kawasaki' } }),
    prisma.brand.upsert({ where: { slug: 'ktm' },     update: {}, create: { slug: 'ktm',      name: 'KTM' } }),
    prisma.brand.upsert({ where: { slug: 'suzuki' },  update: {}, create: { slug: 'suzuki',   name: 'Suzuki' } }),
    prisma.brand.upsert({ where: { slug: 'tvs' },     update: {}, create: { slug: 'tvs',      name: 'TVS' } }),
    prisma.brand.upsert({ where: { slug: 'yamaha' },  update: {}, create: { slug: 'yamaha',   name: 'Yamaha' } }),
  ])
  console.log(`  ✓ ${brands.length} marcas`)

  const cat = Object.fromEntries(categories.map((c) => [c.slug, c.id]))
  const br  = Object.fromEntries(brands.map((b) => [b.slug, b.id]))

  // ── Products ─────────────────────────────────────────────────────────────────
  // helper: upsert product + variants + stock + fitments
  async function seedProduct(p: {
    slug: string; name: string; description: string; sku: string
    categoryId: string; brandId: string; isFeatured?: boolean
    variants: { name: string; type: 'ORIGINAL' | 'ALTERNO' | 'GENERICO'; price: number; compareAt?: number; sku: string; qty: number }[]
    fitments: { brand: string; model: string; yearFrom: number; yearTo: number }[]
  }) {
    const product = await prisma.product.upsert({
      where: { slug: p.slug },
      update: {},
      create: {
        slug: p.slug, name: p.name, description: p.description,
        sku: p.sku, categoryId: p.categoryId, brandId: p.brandId,
        isFeatured: p.isFeatured ?? false, images: [],
      },
    })

    for (const v of p.variants) {
      const variant = await prisma.productVariant.upsert({
        where: { sku: v.sku },
        update: {},
        create: {
          productId: product.id, name: v.name,
          productType: v.type, price: v.price,
          compareAt: v.compareAt ?? null, sku: v.sku,
        },
      })
      await prisma.stock.upsert({
        where: { variantId: variant.id },
        update: {},
        create: { variantId: variant.id, quantity: v.qty, reserved: 0, lowStock: 3 },
      })
    }

    // clear and re-create fitments
    await prisma.vehicleFitment.deleteMany({ where: { productId: product.id } })
    for (const f of p.fitments) {
      await prisma.vehicleFitment.create({
        data: { productId: product.id, brand: f.brand, model: f.model, yearFrom: f.yearFrom, yearTo: f.yearTo },
      })
    }

    return product
  }

  // ── MOTOR (5 products) ───────────────────────────────────────────────────────
  await seedProduct({
    slug: 'kit-cadena-yamaha-fz', name: 'Kit de Cadena Yamaha FZ 2.0',
    description: 'Kit completo de cadena y piñones para Yamaha FZ 2.0. Acero templado de alta resistencia.',
    sku: 'MOT-001', categoryId: cat.motor, brandId: br.yamaha, isFeatured: true,
    variants: [
      { name: 'Original', type: 'ORIGINAL', price: 18500000, compareAt: 21000000, sku: 'MOT-001-OR', qty: 8 },
      { name: 'Alterno DID',   type: 'ALTERNO',  price: 12000000, sku: 'MOT-001-AL', qty: 15 },
      { name: 'Genérico',  type: 'GENERICO', price: 7500000,  sku: 'MOT-001-GE', qty: 20 },
    ],
    fitments: [
      { brand: 'Yamaha', model: 'FZ 2.0',   yearFrom: 2016, yearTo: 2024 },
      { brand: 'Yamaha', model: 'FZ-S',     yearFrom: 2016, yearTo: 2020 },
    ],
  })

  await seedProduct({
    slug: 'piston-motor-honda-cb190', name: 'Pistón Motor Honda CB190R',
    description: 'Pistón de repuesto para motor Honda CB190R. Incluye anillos y pasador.',
    sku: 'MOT-002', categoryId: cat.motor, brandId: br.honda, isFeatured: true,
    variants: [
      { name: 'Original',  type: 'ORIGINAL', price: 32000000, sku: 'MOT-002-OR', qty: 5 },
      { name: 'Alterno',   type: 'ALTERNO',  price: 19000000, sku: 'MOT-002-AL', qty: 10 },
    ],
    fitments: [
      { brand: 'Honda', model: 'CB190R',    yearFrom: 2016, yearTo: 2024 },
      { brand: 'Honda', model: 'CB190X',    yearFrom: 2018, yearTo: 2024 },
    ],
  })

  await seedProduct({
    slug: 'filtro-aceite-bajaj-pulsar', name: 'Filtro de Aceite Bajaj Pulsar 200NS',
    description: 'Filtro de aceite de alta eficiencia para Bajaj Pulsar 200NS.',
    sku: 'MOT-003', categoryId: cat.motor, brandId: br.bajaj,
    variants: [
      { name: 'Original',  type: 'ORIGINAL', price: 4500000, sku: 'MOT-003-OR', qty: 30 },
      { name: 'Genérico',  type: 'GENERICO', price: 2800000, sku: 'MOT-003-GE', qty: 50 },
    ],
    fitments: [
      { brand: 'Bajaj', model: 'Pulsar 200NS', yearFrom: 2012, yearTo: 2024 },
      { brand: 'Bajaj', model: 'Pulsar NS200',  yearFrom: 2017, yearTo: 2024 },
    ],
  })

  await seedProduct({
    slug: 'bujia-iridium-kawasaki-z400', name: 'Bujía Iridium Kawasaki Z400',
    description: 'Bujía de iridio NGK para máximo rendimiento en Kawasaki Z400.',
    sku: 'MOT-004', categoryId: cat.motor, brandId: br.kawasaki,
    variants: [
      { name: 'Original NGK', type: 'ORIGINAL', price: 5800000, sku: 'MOT-004-OR', qty: 20 },
      { name: 'Alterno Denso',type: 'ALTERNO',  price: 4200000, sku: 'MOT-004-AL', qty: 25 },
    ],
    fitments: [
      { brand: 'Kawasaki', model: 'Z400',      yearFrom: 2019, yearTo: 2024 },
      { brand: 'Kawasaki', model: 'Ninja 400',  yearFrom: 2018, yearTo: 2024 },
    ],
  })

  await seedProduct({
    slug: 'kit-embrague-ktm-duke-200', name: 'Kit de Embrague KTM Duke 200',
    description: 'Kit completo de discos y resortes de embrague para KTM Duke 200.',
    sku: 'MOT-005', categoryId: cat.motor, brandId: br.ktm,
    variants: [
      { name: 'Original',  type: 'ORIGINAL', price: 28000000, sku: 'MOT-005-OR', qty: 4 },
      { name: 'Alterno',   type: 'ALTERNO',  price: 17500000, sku: 'MOT-005-AL', qty: 8 },
    ],
    fitments: [
      { brand: 'KTM', model: 'Duke 200', yearFrom: 2012, yearTo: 2024 },
      { brand: 'KTM', model: 'Duke 250', yearFrom: 2017, yearTo: 2024 },
    ],
  })

  // ── FRENOS (5 products) ──────────────────────────────────────────────────────
  await seedProduct({
    slug: 'pastilla-freno-delantera-yamaha-fz', name: 'Pastilla de Freno Delantera Yamaha FZ 2.0',
    description: 'Pastillas de freno delanteras de alto rendimiento para Yamaha FZ 2.0.',
    sku: 'FRE-001', categoryId: cat.frenos, brandId: br.yamaha, isFeatured: true,
    variants: [
      { name: 'Original',      type: 'ORIGINAL', price: 8900000, compareAt: 10500000, sku: 'FRE-001-OR', qty: 12 },
      { name: 'Alterno Brembo',type: 'ALTERNO',  price: 7200000, sku: 'FRE-001-AL', qty: 18 },
      { name: 'Genérico',      type: 'GENERICO', price: 4500000, sku: 'FRE-001-GE', qty: 35 },
    ],
    fitments: [
      { brand: 'Yamaha', model: 'FZ 2.0',   yearFrom: 2016, yearTo: 2024 },
      { brand: 'Yamaha', model: 'FZ-S',     yearFrom: 2016, yearTo: 2021 },
      { brand: 'Yamaha', model: 'MT-03',    yearFrom: 2019, yearTo: 2024 },
    ],
  })

  await seedProduct({
    slug: 'disco-freno-delantero-honda-cb300', name: 'Disco de Freno Delantero Honda CB300R',
    description: 'Disco de freno flotante de acero inoxidable para Honda CB300R.',
    sku: 'FRE-002', categoryId: cat.frenos, brandId: br.honda,
    variants: [
      { name: 'Original',  type: 'ORIGINAL', price: 15500000, sku: 'FRE-002-OR', qty: 6 },
      { name: 'Alterno',   type: 'ALTERNO',  price: 10800000, sku: 'FRE-002-AL', qty: 10 },
    ],
    fitments: [
      { brand: 'Honda', model: 'CB300R',    yearFrom: 2018, yearTo: 2024 },
      { brand: 'Honda', model: 'CB300F',    yearFrom: 2015, yearTo: 2019 },
    ],
  })

  await seedProduct({
    slug: 'liquido-frenos-dot4', name: 'Líquido de Frenos DOT4 500ml',
    description: 'Líquido de frenos sintético DOT4 para uso en motos de calle y deportivas.',
    sku: 'FRE-003', categoryId: cat.frenos, brandId: br.suzuki,
    variants: [
      { name: 'Motul',    type: 'ORIGINAL', price: 3800000, sku: 'FRE-003-OR', qty: 40 },
      { name: 'Genérico', type: 'GENERICO', price: 1900000, sku: 'FRE-003-GE', qty: 60 },
    ],
    fitments: [
      { brand: 'Yamaha',   model: 'FZ 2.0',      yearFrom: 2016, yearTo: 2024 },
      { brand: 'Honda',    model: 'CB190R',       yearFrom: 2016, yearTo: 2024 },
      { brand: 'Kawasaki', model: 'Z400',         yearFrom: 2019, yearTo: 2024 },
      { brand: 'Suzuki',   model: 'Gixxer 250',   yearFrom: 2019, yearTo: 2024 },
      { brand: 'KTM',      model: 'Duke 200',     yearFrom: 2012, yearTo: 2024 },
    ],
  })

  await seedProduct({
    slug: 'pastilla-freno-trasera-kawasaki-z400', name: 'Pastilla de Freno Trasera Kawasaki Z400',
    description: 'Pastillas traseras sinterizadas para frenado preciso en Kawasaki Z400.',
    sku: 'FRE-004', categoryId: cat.frenos, brandId: br.kawasaki,
    variants: [
      { name: 'Original',  type: 'ORIGINAL', price: 7500000, sku: 'FRE-004-OR', qty: 10 },
      { name: 'Alterno',   type: 'ALTERNO',  price: 5200000, sku: 'FRE-004-AL', qty: 15 },
      { name: 'Genérico',  type: 'GENERICO', price: 3200000, sku: 'FRE-004-GE', qty: 25 },
    ],
    fitments: [
      { brand: 'Kawasaki', model: 'Z400',     yearFrom: 2019, yearTo: 2024 },
      { brand: 'Kawasaki', model: 'Z300',     yearFrom: 2015, yearTo: 2018 },
    ],
  })

  await seedProduct({
    slug: 'cable-freno-trasero-tvs-apache', name: 'Cable de Freno Trasero TVS Apache RTR 200',
    description: 'Cable de freno trasero de acero inoxidable recubierto para TVS Apache RTR 200.',
    sku: 'FRE-005', categoryId: cat.frenos, brandId: br.tvs,
    variants: [
      { name: 'Original',  type: 'ORIGINAL', price: 4200000, sku: 'FRE-005-OR', qty: 15 },
      { name: 'Genérico',  type: 'GENERICO', price: 2100000, sku: 'FRE-005-GE', qty: 30 },
    ],
    fitments: [
      { brand: 'TVS', model: 'Apache RTR 200 4V', yearFrom: 2016, yearTo: 2024 },
      { brand: 'TVS', model: 'Apache RTR 160',    yearFrom: 2018, yearTo: 2024 },
    ],
  })

  // ── LLANTAS (5 products) ─────────────────────────────────────────────────────
  await seedProduct({
    slug: 'llanta-delantera-yamaha-fz-110-70-17', name: 'Llanta Delantera Yamaha FZ 110/70-17',
    description: 'Llanta delantera tubeless 110/70-17 para Yamaha FZ 2.0 y FZ-S.',
    sku: 'LLA-001', categoryId: cat.llantas, brandId: br.yamaha, isFeatured: true,
    variants: [
      { name: 'Original Yamaha',  type: 'ORIGINAL', price: 22000000, sku: 'LLA-001-OR', qty: 5 },
      { name: 'Pirelli Sport',    type: 'ALTERNO',  price: 28000000, sku: 'LLA-001-AL', qty: 8 },
      { name: 'Genérico Asian',   type: 'GENERICO', price: 13500000, sku: 'LLA-001-GE', qty: 12 },
    ],
    fitments: [
      { brand: 'Yamaha', model: 'FZ 2.0', yearFrom: 2016, yearTo: 2024 },
      { brand: 'Yamaha', model: 'FZ-S',   yearFrom: 2016, yearTo: 2021 },
      { brand: 'Yamaha', model: 'MT-03',  yearFrom: 2019, yearTo: 2024 },
    ],
  })

  await seedProduct({
    slug: 'llanta-trasera-honda-cb190-140-70-17', name: 'Llanta Trasera Honda CB190R 140/70-17',
    description: 'Llanta trasera tubeless 140/70-17 para Honda CB190R.',
    sku: 'LLA-002', categoryId: cat.llantas, brandId: br.honda,
    variants: [
      { name: 'Original Honda',   type: 'ORIGINAL', price: 25000000, sku: 'LLA-002-OR', qty: 4 },
      { name: 'Pirelli Diablo',   type: 'ALTERNO',  price: 32000000, sku: 'LLA-002-AL', qty: 6 },
      { name: 'Genérico',         type: 'GENERICO', price: 15000000, sku: 'LLA-002-GE', qty: 10 },
    ],
    fitments: [
      { brand: 'Honda', model: 'CB190R', yearFrom: 2016, yearTo: 2024 },
    ],
  })

  await seedProduct({
    slug: 'llanta-delantera-bajaj-pulsar-90-90-17', name: 'Llanta Delantera Bajaj Pulsar 90/90-17',
    description: 'Llanta delantera 90/90-17 tubeless para Bajaj Pulsar 200NS.',
    sku: 'LLA-003', categoryId: cat.llantas, brandId: br.bajaj,
    variants: [
      { name: 'Original',     type: 'ORIGINAL', price: 16000000, sku: 'LLA-003-OR', qty: 7 },
      { name: 'Maxxis',       type: 'ALTERNO',  price: 19000000, sku: 'LLA-003-AL', qty: 9 },
      { name: 'Genérico',     type: 'GENERICO', price: 9500000,  sku: 'LLA-003-GE', qty: 15 },
    ],
    fitments: [
      { brand: 'Bajaj', model: 'Pulsar 200NS',   yearFrom: 2012, yearTo: 2024 },
      { brand: 'Bajaj', model: 'Pulsar 180',     yearFrom: 2010, yearTo: 2024 },
    ],
  })

  await seedProduct({
    slug: 'llanta-todoterreno-ktm-duke-110-70-17', name: 'Llanta Todoterreno KTM Duke 110/70-17',
    description: 'Llanta delantera mixta para uso en ciudad y campo para KTM Duke 200.',
    sku: 'LLA-004', categoryId: cat.llantas, brandId: br.ktm,
    variants: [
      { name: 'Metzeler Enduro', type: 'ALTERNO', price: 35000000, sku: 'LLA-004-AL', qty: 4 },
      { name: 'Genérico',        type: 'GENERICO',price: 16000000, sku: 'LLA-004-GE', qty: 8 },
    ],
    fitments: [
      { brand: 'KTM', model: 'Duke 200', yearFrom: 2012, yearTo: 2024 },
    ],
  })

  await seedProduct({
    slug: 'llanta-trasera-suzuki-gixxer-150-60-17', name: 'Llanta Trasera Suzuki Gixxer 150/60-17',
    description: 'Llanta trasera radial 150/60-17 para Suzuki Gixxer 250.',
    sku: 'LLA-005', categoryId: cat.llantas, brandId: br.suzuki,
    variants: [
      { name: 'Original Suzuki', type: 'ORIGINAL', price: 28000000, sku: 'LLA-005-OR', qty: 5 },
      { name: 'Maxxis Victra',   type: 'ALTERNO',  price: 24000000, sku: 'LLA-005-AL', qty: 7 },
    ],
    fitments: [
      { brand: 'Suzuki', model: 'Gixxer 250', yearFrom: 2019, yearTo: 2024 },
      { brand: 'Suzuki', model: 'GSX-S150',   yearFrom: 2017, yearTo: 2022 },
    ],
  })

  // ── ELÉCTRICO (5 products) ───────────────────────────────────────────────────
  await seedProduct({
    slug: 'bateria-12v-yamaha-fz', name: 'Batería 12V 6Ah Yamaha FZ 2.0',
    description: 'Batería de gel libre de mantenimiento para Yamaha FZ 2.0.',
    sku: 'ELE-001', categoryId: cat.electrico, brandId: br.yamaha, isFeatured: true,
    variants: [
      { name: 'Original Yuasa', type: 'ORIGINAL', price: 12000000, compareAt: 14000000, sku: 'ELE-001-OR', qty: 8 },
      { name: 'Alterno Motobatt', type: 'ALTERNO',price: 8500000, sku: 'ELE-001-AL', qty: 12 },
      { name: 'Genérico',         type: 'GENERICO',price: 5500000, sku: 'ELE-001-GE', qty: 20 },
    ],
    fitments: [
      { brand: 'Yamaha', model: 'FZ 2.0',   yearFrom: 2016, yearTo: 2024 },
      { brand: 'Yamaha', model: 'FZ-S',     yearFrom: 2016, yearTo: 2021 },
      { brand: 'Yamaha', model: 'MT-03',    yearFrom: 2019, yearTo: 2024 },
    ],
  })

  await seedProduct({
    slug: 'bobina-encendido-honda-cb190', name: 'Bobina de Encendido Honda CB190R',
    description: 'Bobina de encendido de alta energía para Honda CB190R.',
    sku: 'ELE-002', categoryId: cat.electrico, brandId: br.honda,
    variants: [
      { name: 'Original',  type: 'ORIGINAL', price: 9500000,  sku: 'ELE-002-OR', qty: 6 },
      { name: 'Alterno',   type: 'ALTERNO',  price: 6200000,  sku: 'ELE-002-AL', qty: 10 },
    ],
    fitments: [
      { brand: 'Honda', model: 'CB190R', yearFrom: 2016, yearTo: 2024 },
    ],
  })

  await seedProduct({
    slug: 'regulador-voltaje-bajaj-pulsar', name: 'Regulador de Voltaje Bajaj Pulsar 200NS',
    description: 'Regulador-rectificador de voltaje para Bajaj Pulsar 200NS.',
    sku: 'ELE-003', categoryId: cat.electrico, brandId: br.bajaj,
    variants: [
      { name: 'Original',  type: 'ORIGINAL', price: 7800000, sku: 'ELE-003-OR', qty: 8 },
      { name: 'Genérico',  type: 'GENERICO', price: 4200000, sku: 'ELE-003-GE', qty: 15 },
    ],
    fitments: [
      { brand: 'Bajaj', model: 'Pulsar 200NS', yearFrom: 2012, yearTo: 2024 },
    ],
  })

  await seedProduct({
    slug: 'faro-led-universal-h4', name: 'Faro LED Universal H4 Hi/Lo',
    description: 'Faro LED H4 de alta luminosidad, compatible con múltiples modelos.',
    sku: 'ELE-004', categoryId: cat.electrico, brandId: br.kawasaki,
    variants: [
      { name: '6000K Blanco',  type: 'ALTERNO', price: 8500000,  sku: 'ELE-004-AL', qty: 20 },
      { name: 'Genérico',      type: 'GENERICO',price: 4500000,  sku: 'ELE-004-GE', qty: 30 },
    ],
    fitments: [
      { brand: 'Yamaha',   model: 'FZ 2.0',         yearFrom: 2016, yearTo: 2020 },
      { brand: 'Honda',    model: 'CB190R',          yearFrom: 2016, yearTo: 2020 },
      { brand: 'Kawasaki', model: 'Z400',            yearFrom: 2019, yearTo: 2022 },
      { brand: 'Bajaj',    model: 'Pulsar 200NS',    yearFrom: 2012, yearTo: 2020 },
      { brand: 'KTM',      model: 'Duke 200',        yearFrom: 2012, yearTo: 2020 },
    ],
  })

  await seedProduct({
    slug: 'cdi-ktm-duke-200', name: 'CDI KTM Duke 200',
    description: 'Unidad CDI de encendido electrónico para KTM Duke 200.',
    sku: 'ELE-005', categoryId: cat.electrico, brandId: br.ktm,
    variants: [
      { name: 'Original',  type: 'ORIGINAL', price: 18000000, sku: 'ELE-005-OR', qty: 4 },
      { name: 'Alterno',   type: 'ALTERNO',  price: 12500000, sku: 'ELE-005-AL', qty: 6 },
    ],
    fitments: [
      { brand: 'KTM', model: 'Duke 200', yearFrom: 2012, yearTo: 2024 },
    ],
  })

  console.log('  ✓ 20 productos con variantes, stock y fitments')
  console.log('✅ Seed completado exitosamente')
}

main()
  .catch((e) => { console.error(e); process.exit(1) })
  .finally(async () => { await prisma.$disconnect(); await pool.end() })
