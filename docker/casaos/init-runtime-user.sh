#!/usr/bin/env bash

# MYSQL_USER already owns the app schema for Alembic. Give the API a DML-only account.
: "${KP_DB_APP_PASSWORD:?Set KP_DB_APP_PASSWORD before initializing MySQL}"
case "$KP_DB_APP_PASSWORD" in
  *$'\n'* | *$'\r'*) echo 'KP_DB_APP_PASSWORD must be a single line' >&2; exit 1 ;;
esac
runtime_password=${KP_DB_APP_PASSWORD//\'/\'\'}

docker_process_sql <<SQL
SET SESSION sql_mode = 'NO_BACKSLASH_ESCAPES';
CREATE USER 'klasifipajak_app'@'%' IDENTIFIED BY '$runtime_password';
GRANT SELECT, INSERT, UPDATE, DELETE ON klasifipajak.* TO 'klasifipajak_app'@'%';
SQL

unset runtime_password
