FROM postgres:17-alpine
COPY init.sql /docker-entrypoint-initdb.d/01-init.sql
COPY seed.sql /seed/seed.sql
EXPOSE 5432
