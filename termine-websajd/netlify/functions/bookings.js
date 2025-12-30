const { Pool } = require("pg");

const connectionString = process.env.DATABASE_URL;

const pool = connectionString
  ? new Pool({
      connectionString,
      ssl: { rejectUnauthorized: false }
    })
  : null;

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "Content-Type",
  "Access-Control-Allow-Methods": "GET,POST,DELETE,OPTIONS"
};

function respond(statusCode, body, contentType) {
  const headers = { ...corsHeaders };
  let payload = body;

  if (payload == null) {
    payload = "";
  }

  if (contentType) {
    headers["Content-Type"] = contentType;
    if (typeof payload !== "string") {
      payload = contentType.includes("json") ? JSON.stringify(payload) : String(payload);
    }
  } else if (typeof payload === "string") {
    headers["Content-Type"] = "text/plain";
  } else {
    headers["Content-Type"] = "application/json";
    payload = JSON.stringify(payload);
  }

  return { statusCode, headers, body: payload };
}

function respondJson(statusCode, payload) {
  return respond(statusCode, payload, "application/json");
}

function respondText(statusCode, message) {
  return respond(statusCode, String(message), "text/plain");
}

function parseJson(body) {
  if (!body) {
    return { value: null, error: null };
  }

  try {
    return { value: JSON.parse(body), error: null };
  } catch (err) {
    return { value: null, error: "Invalid JSON." };
  }
}

function validateEntry(entry) {
  const required = ["barber", "date", "time", "name", "phone"];
  for (const field of required) {
    if (!entry || typeof entry[field] !== "string" || !entry[field].trim()) {
      return `Missing ${field}.`;
    }
  }
  return null;
}

async function handleGet(event) {
  const params = event.queryStringParameters || {};
  const values = [];
  const conditions = [];

  if (params.barber) {
    values.push(params.barber);
    conditions.push(`barber = $${values.length}`);
  }

  if (params.date) {
    values.push(params.date);
    conditions.push(`"date" = $${values.length}`);
  }

  const whereClause = conditions.length ? `WHERE ${conditions.join(" AND ")}` : "";
  const sql = `
    SELECT id, barber, "date", "time", name, phone, created_at
    FROM bookings
    ${whereClause}
    ORDER BY "date" ASC, "time" ASC
  `;

  const result = await pool.query(sql, values);
  return respondJson(200, result.rows);
}

async function handlePost(event) {
  const { value, error } = parseJson(event.body);
  if (error) {
    return respondText(400, error);
  }

  const entries = Array.isArray(value) ? value : value ? [value] : [];
  if (!entries.length) {
    return respondText(400, "Missing booking data.");
  }

  const values = [];
  const placeholders = [];

  for (const entry of entries) {
    const validationError = validateEntry(entry);
    if (validationError) {
      return respondText(400, validationError);
    }

    const baseIndex = values.length;
    values.push(
      entry.barber.trim(),
      entry.date.trim(),
      entry.time.trim(),
      entry.name.trim(),
      entry.phone.trim()
    );

    placeholders.push(
      `($${baseIndex + 1}, $${baseIndex + 2}, $${baseIndex + 3}, $${baseIndex + 4}, $${baseIndex + 5})`
    );
  }

  const client = await pool.connect();
  try {
    await client.query("BEGIN");

    const sql = `
      INSERT INTO bookings (barber, "date", "time", name, phone)
      VALUES ${placeholders.join(", ")}
    `;

    await client.query(sql, values);
    await client.query("COMMIT");

    return respondJson(201, { ok: true, inserted: entries.length });
  } catch (err) {
    await client.query("ROLLBACK");
    if (err && err.code === "23505") {
      return respondText(409, "Slot already booked.");
    }
    console.error(err);
    return respondText(500, "Server error.");
  } finally {
    client.release();
  }
}

async function handleDelete(event) {
  const { value, error } = parseJson(event.body);
  if (error) {
    return respondText(400, error);
  }

  const row = value || {};
  const required = ["barber", "date", "time", "name", "phone"];
  for (const field of required) {
    if (!row[field] || typeof row[field] !== "string") {
      return respondText(400, `Missing ${field}.`);
    }
  }

  const sql = `
    DELETE FROM bookings
    WHERE barber = $1 AND "date" = $2 AND "time" = $3 AND name = $4 AND phone = $5
  `;
  const values = [
    row.barber.trim(),
    row.date.trim(),
    row.time.trim(),
    row.name.trim(),
    row.phone.trim()
  ];

  const result = await pool.query(sql, values);
  return respondJson(200, { ok: true, deleted: result.rowCount });
}

exports.handler = async event => {
  if (event.httpMethod === "OPTIONS") {
    return respond(204, "", "text/plain");
  }

  if (!pool) {
    return respondText(500, "Database not configured.");
  }

  try {
    switch (event.httpMethod) {
      case "GET":
        return await handleGet(event);
      case "POST":
        return await handlePost(event);
      case "DELETE":
        return await handleDelete(event);
      default:
        return respondText(405, "Method not allowed.");
    }
  } catch (err) {
    console.error(err);
    return respondText(500, "Server error.");
  }
};
