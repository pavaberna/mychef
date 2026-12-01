export const config = {
  port: Number(process.env.PORT ?? 3000),
  db: {
    host: process.env.DB_HOST ?? "localhost",
    port: Number(process.env.DB_PORT ?? 5433),
    user: process.env.DB_USER ?? "mychef",
    password: process.env.DB_PASSWORD ?? "mychef",
    database: process.env.DB_NAME ?? "mychef",
  },
};
