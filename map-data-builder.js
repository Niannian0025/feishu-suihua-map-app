const fs = require("fs");
const path = require("path");
const { execFileSync } = require("child_process");

const FEISHU_API = "https://open.feishu.cn/open-apis";
const BASE_TOKEN = process.env.FEISHU_BASE_TOKEN || "LTNAbCQJ7a1zVVs3hcAcvjM6n2w";
const REGION_TABLE_ID = process.env.FEISHU_REGION_TABLE_ID || "tblEWw8cXvTgQc3w";
const APP_DIR = __dirname;

const CENTER = {
  name: "绥化大北农工厂",
  lat: 46.621201,
  lng: 126.985999,
  address: "当前中心点来自原始表格，正式使用前建议用高德坐标拾取器校准到厂门或厂区中心",
};

let tenantToken = "";
let tenantTokenExpireAt = 0;

function readJson(name) {
  return JSON.parse(fs.readFileSync(path.join(APP_DIR, name), "utf8").replace(/^\uFEFF/, ""));
}

function hasFeishuCloudConfig() {
  return Boolean(process.env.FEISHU_APP_ID && process.env.FEISHU_APP_SECRET);
}

async function getTenantAccessToken() {
  if (tenantToken && Date.now() < tenantTokenExpireAt) return tenantToken;
  const res = await fetch(`${FEISHU_API}/auth/v3/tenant_access_token/internal`, {
    method: "POST",
    headers: { "Content-Type": "application/json; charset=utf-8" },
    body: JSON.stringify({
      app_id: process.env.FEISHU_APP_ID,
      app_secret: process.env.FEISHU_APP_SECRET,
    }),
  });
  const payload = await res.json();
  if (!res.ok || payload.code !== 0) {
    throw new Error(`飞书授权失败：${payload.msg || res.statusText}`);
  }
  tenantToken = payload.tenant_access_token;
  tenantTokenExpireAt = Date.now() + Math.max(60, payload.expire - 120) * 1000;
  return tenantToken;
}

async function feishuGet(pathname) {
  const token = await getTenantAccessToken();
  const res = await fetch(`${FEISHU_API}${pathname}`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  const payload = await res.json();
  if (!res.ok || payload.code !== 0) {
    throw new Error(`飞书接口读取失败：${payload.msg || res.statusText}`);
  }
  return payload.data || {};
}

async function listAll(pathname) {
  const items = [];
  let pageToken = "";
  do {
    const sep = pathname.includes("?") ? "&" : "?";
    const url = `${pathname}${sep}page_size=500${pageToken ? `&page_token=${encodeURIComponent(pageToken)}` : ""}`;
    const data = await feishuGet(url);
    items.push(...(data.items || []));
    pageToken = data.has_more ? data.page_token : "";
  } while (pageToken);
  return items;
}

async function loadRegionRowsFromApi() {
  const fields = await listAll(`/bitable/v1/apps/${BASE_TOKEN}/tables/${REGION_TABLE_ID}/fields`);
  const fieldNameById = new Map(fields.map((field) => [field.field_id, field.field_name]));
  const records = await listAll(`/bitable/v1/apps/${BASE_TOKEN}/tables/${REGION_TABLE_ID}/records`);

  return records.map((record) => {
    const byName = {};
    Object.entries(record.fields || {}).forEach(([key, value]) => {
      byName[fieldNameById.get(key) || key] = value;
    });
    return normalizeRegionRow(byName);
  }).filter((row) => row.name);
}

function runLark(args) {
  const runJs = "C:\\Users\\55284\\AppData\\Roaming\\npm\\node_modules\\@larksuite\\cli\\scripts\\run.js";
  return execFileSync("node", [runJs, ...args], {
    cwd: path.resolve(APP_DIR, "..", ".."),
    encoding: "utf8",
    stdio: ["ignore", "pipe", "pipe"],
  });
}

function loadRegionRowsFromCli() {
  const raw = runLark([
    "base", "+record-list",
    "--base-token", BASE_TOKEN,
    "--table-id", REGION_TABLE_ID,
    "--limit", "500",
    "--format", "json",
  ]);
  const res = JSON.parse(raw).data;
  const idx = Object.fromEntries(res.fields.map((field, index) => [field, index]));
  return res.data.map((arr) => normalizeRegionRow({
    区域名称: arr[idx["区域名称"]],
    行政级别: arr[idx["行政级别"]],
    坐标定位: arr[idx["坐标定位"]],
    战略等级: arr[idx["战略等级"]],
    推荐打法: arr[idx["推荐打法"]],
    竞品强度: arr[idx["竞品强度"]],
    现有客户数: arr[idx["现有客户数"]],
    潜在客户数: arr[idx["潜在客户数"]],
    闲置猪舍数: arr[idx["闲置猪舍数"]],
    月销量: arr[idx["月销量"]],
    最近跑访日期: arr[idx["最近跑访日期"]],
    "30天跑访次数": arr[idx["30天跑访次数"]],
    "90天跑访次数": arr[idx["90天跑访次数"]],
    覆盖状态: arr[idx["覆盖状态"]],
    路线优先级: arr[idx["路线优先级"]],
  })).filter((row) => row.name);
}

async function loadRegionRows() {
  if (hasFeishuCloudConfig()) return loadRegionRowsFromApi();
  return loadRegionRowsFromCli();
}

function textValue(value) {
  if (value === null || value === undefined) return "";
  if (Array.isArray(value)) return value.map(textValue).filter(Boolean).join("、");
  if (typeof value === "object") {
    if (typeof value.text === "string") return value.text;
    if (typeof value.name === "string") return value.name;
    if (value.value !== undefined) return textValue(value.value);
    return "";
  }
  return String(value);
}

function numberValue(value) {
  if (Array.isArray(value)) return numberValue(value[0]);
  if (value && typeof value === "object" && value.value !== undefined) return numberValue(value.value);
  const num = Number(value);
  return Number.isFinite(num) ? num : 0;
}

function locationValue(value) {
  if (!value) return {};
  if (Array.isArray(value)) return locationValue(value[0]);
  if (typeof value === "string") {
    try {
      return locationValue(JSON.parse(value));
    } catch {
      const parts = value.split(",").map(Number);
      if (parts.length >= 2 && Number.isFinite(parts[0]) && Number.isFinite(parts[1])) {
        return { lng: parts[0], lat: parts[1] };
      }
      return {};
    }
  }
  if (typeof value === "object") {
    const lat = Number(value.lat ?? value.latitude);
    const lng = Number(value.lng ?? value.lon ?? value.longitude);
    if (Number.isFinite(lat) && Number.isFinite(lng)) return { lat, lng };
  }
  return {};
}

function normalizeRegionRow(fields) {
  const loc = locationValue(fields.坐标定位);
  return {
    name: textValue(fields.区域名称),
    level: textValue(fields.行政级别),
    lat: loc.lat,
    lng: loc.lng,
    strategy: textValue(fields.战略等级),
    play: textValue(fields.推荐打法),
    competitor: textValue(fields.竞品强度),
    customers: numberValue(fields.现有客户数),
    leads: numberValue(fields.潜在客户数),
    barns: numberValue(fields.闲置猪舍数),
    sales: numberValue(fields.月销量),
    lastVisit: textValue(fields.最近跑访日期) || null,
    visit30: numberValue(fields["30天跑访次数"]),
    visit90: numberValue(fields["90天跑访次数"]),
    coverage: textValue(fields.覆盖状态),
    routePriority: numberValue(fields.路线优先级),
  };
}

function distKm(a, b) {
  if (!Number.isFinite(a.lat) || !Number.isFinite(b.lat)) return Infinity;
  const R = 6371;
  const dLat = (b.lat - a.lat) * Math.PI / 180;
  const dLng = (b.lng - a.lng) * Math.PI / 180;
  const la1 = a.lat * Math.PI / 180;
  const la2 = b.lat * Math.PI / 180;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(la1) * Math.cos(la2) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

function coordFromGeo(geo) {
  return geo ? {
    lng: Number(geo.lng),
    lat: Number(geo.lat),
    formatted: geo.formatted_address,
    level: geo.level,
  } : {};
}

function mergeRow(target, row) {
  if (!row) return target;
  return {
    ...target,
    strategy: row.strategy || target.strategy || "",
    play: row.play || target.play || "",
    competitor: row.competitor || target.competitor || "",
    customers: row.customers || 0,
    leads: row.leads || 0,
    barns: row.barns || 0,
    sales: row.sales || 0,
    lastVisit: row.lastVisit || null,
    visit30: row.visit30 || 0,
    visit90: row.visit90 || 0,
    coverage: row.coverage || "",
    routePriority: row.routePriority || 0,
  };
}

async function buildMapData() {
  const hierarchy = readJson("admin_hierarchy_rural.json");
  const countyCenters = readJson("county_centers.json");
  const geocodeResults = readJson("amap_geocode_results.json");
  const regionRows = await loadRegionRows();

  const geo = new Map(
    geocodeResults
      .filter((row) => row.lng !== null && row.lat !== null)
      .map((row) => [`${row.type}|${row.county}|${row.town}|${row.village || ""}`, row])
  );
  const rowByName = new Map(regionRows.map((row) => [row.name, row]));

  const data = hierarchy.map((county) => {
    const center = countyCenters[county.name]?.center;
    const countyNode = {
      code: county.code,
      name: county.name,
      lng: center?.[0],
      lat: center?.[1],
    };
    countyNode.distance = distKm(CENTER, countyNode);
    countyNode.hasCoord = Number.isFinite(countyNode.lat);
    countyNode.towns = county.streets.map((town) => {
      const townNode = mergeRow({
        code: town.code,
        name: town.name,
        county: county.name,
        ...coordFromGeo(geo.get(`town|${county.name}|${town.name}|`)),
      }, rowByName.get(town.name));
      townNode.distance = distKm(CENTER, townNode);
      townNode.hasCoord = Number.isFinite(townNode.lat);
      townNode.inRange = townNode.hasCoord && townNode.distance <= 50;
      townNode.villages = town.villages.map((village) => {
        const villageNode = mergeRow({
          code: village.code,
          name: village.name,
          county: county.name,
          town: town.name,
          ...coordFromGeo(geo.get(`village|${county.name}|${town.name}|${village.name}`)),
        }, rowByName.get(village.name));
        villageNode.distance = distKm(CENTER, villageNode);
        villageNode.hasCoord = Number.isFinite(villageNode.lat);
        villageNode.inRange = villageNode.hasCoord && villageNode.distance <= 50;
        return villageNode;
      });
      return townNode;
    });
    return countyNode;
  });

  const towns = data.flatMap((county) => county.towns);
  const villages = data.flatMap((county) => county.towns.flatMap((town) => town.villages));
  return {
    updatedAt: new Date().toISOString(),
    center: CENTER,
    data,
    stats: {
      counties: data.length,
      townsTotal: towns.length,
      townsIn50: towns.filter((town) => town.inRange).length,
      townsGeocoded: towns.filter((town) => town.hasCoord).length,
      villagesTotal: villages.length,
      villagesIn50: villages.filter((village) => village.inRange).length,
      villagesGeocoded: villages.filter((village) => village.hasCoord).length,
    },
  };
}

module.exports = { buildMapData };
