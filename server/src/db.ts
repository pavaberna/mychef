import { Pool, types } from "pg";

export const port = Number(process.env.PORT ?? 3000);

export const pool = new Pool({
  host: process.env.DB_HOST ?? "localhost",
  port: Number(process.env.DB_PORT ?? 5433),
  user: process.env.DB_USER ?? "mychef",
  password: process.env.DB_PASSWORD ?? "mychef",
  database: process.env.DB_NAME ?? "mychef",
});

types.setTypeParser(1700, (value) => parseFloat(value));
types.setTypeParser(1082, (value) => value);
