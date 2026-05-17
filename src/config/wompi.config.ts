export const wompiConfig = () => ({
  publicKey: process.env.WOMPI_PUBLIC_KEY ?? '',
  privateKey: process.env.WOMPI_PRIVATE_KEY ?? '',
  eventsSecret: process.env.WOMPI_EVENTS_SECRET ?? '',
  integritySecret: process.env.WOMPI_INTEGRITY_SECRET ?? '',
})
