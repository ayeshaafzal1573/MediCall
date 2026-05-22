import psycopg2
conn = psycopg2.connect('postgresql://postgres:test@localhost:5433/ncs_db')
cur = conn.cursor()
cur.execute('SELECT "deviceId", "connectionStatus", "ipAddress" FROM devices ORDER BY "deviceId"')
for r in cur.fetchall():
    print(r)
conn.close()
