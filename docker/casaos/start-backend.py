"""Build a database URL for the bundled MySQL service and start the configured process."""

import os
import sys
from urllib.parse import quote

if not (os.environ.get("DATABASE_URL") or os.environ.get("MIGRATE_DATABASE_URL")):
    username = os.environ["KP_DB_USER"]
    password = quote(os.environ["KP_DB_PASSWORD"], safe="")
    os.environ["DATABASE_URL"] = f"mysql+pymysql://{username}:{password}@mysql:3306/klasifipajak"

os.execvp(sys.argv[1], sys.argv[1:])
