#!/bin/sh
set -eu

MYSQL_PWD="$MYSQL_PASSWORD" exec mysql --protocol=TCP --host=127.0.0.1 \
    --user="$MYSQL_USER" "$MYSQL_DATABASE" --execute='SELECT 1'
