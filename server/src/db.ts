import { Pool, types } from "pg";
import { config } from "./config";

export const pool = new Pool(config.db);

types.setTypeParser(1700, (value) => parseFloat(value));
