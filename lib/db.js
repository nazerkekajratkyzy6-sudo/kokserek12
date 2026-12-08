'use strict';
// Neon serverless драйвері (HTTP). DATABASE_URL тек серверде оқылады және ешқашан клиентке/логқа шықпайды.
let executor = null;

function setExecutor(fn) { executor = fn; }

function getExecutor() {
  if (executor) { return executor; }
  const url = process.env.DATABASE_URL;
  if (!url) {
    const err = new Error('DATABASE_URL is not set');
    err.status = 500; err.code = 'config';
    throw err;
  }
  const { neon } = require('@neondatabase/serverless');
  const sql = neon(url);
  executor = (text, params) => sql.query(text, params || []);
  return executor;
}

// Параметрленген SQL ғана: $1, $2 ... Қайтарады: жолдар массиві.
async function query(text, params) {
  return getExecutor()(text, params || []);
}

module.exports = { query, setExecutor };
