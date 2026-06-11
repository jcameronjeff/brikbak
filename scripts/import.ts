/**
 * Imports the full LEGO set catalogue from the Rebrickable bulk data downloads.
 *
 * Source: https://rebrickable.com/downloads/ (themes.csv.gz, sets.csv.gz)
 * These files are published by Rebrickable under their API/Data terms — see the
 * README for attribution requirements.
 *
 * Usage:
 *   npm run import            # download fresh data and load it into the DB
 *   npm run import -- --local # parse from ./data/*.csv.gz without downloading
 *
 * The script is idempotent: it upserts by primary key, so re-running it updates
 * existing rows and inserts new ones without creating duplicates.
 */
import { createGunzip } from "node:zlib";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import { createReadStream, existsSync, mkdirSync } from "node:fs";
import { writeFile, readFile } from "node:fs/promises";
import { join } from "node:path";
import { parse } from "csv-parse";
import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

const CDN_BASE = "https://cdn.rebrickable.com/media/downloads";
const DATA_DIR = join(process.cwd(), "data");
const BATCH_SIZE = 1000;

const useLocal = process.argv.includes("--local");

interface ThemeRow {
  id: string;
  name: string;
  parent_id: string;
}

interface SetRow {
  set_num: string;
  name: string;
  year: string;
  theme_id: string;
  num_parts: string;
  img_url: string;
}

/** Returns the gunzipped CSV text for a given Rebrickable download. */
async function loadCsv(name: string): Promise<string> {
  const localPath = join(DATA_DIR, `${name}.csv.gz`);

  if (useLocal) {
    if (!existsSync(localPath)) {
      throw new Error(
        `--local was passed but ${localPath} does not exist. Run without --local to download it first.`,
      );
    }
    console.log(`  reading cached ${name}.csv.gz`);
    return gunzipBuffer(await readFile(localPath));
  }

  const url = `${CDN_BASE}/${name}.csv.gz`;
  console.log(`  downloading ${url}`);
  const res = await fetch(url);
  if (!res.ok) {
    throw new Error(`Failed to download ${url}: ${res.status} ${res.statusText}`);
  }
  const buf = Buffer.from(await res.arrayBuffer());

  // Cache the raw download so a later `--local` run can skip the network.
  mkdirSync(DATA_DIR, { recursive: true });
  await writeFile(localPath, buf);

  return gunzipBuffer(buf);
}

/** Gunzips a gzip buffer into a UTF-8 string. */
async function gunzipBuffer(buf: Buffer): Promise<string> {
  const chunks: Buffer[] = [];
  const gunzip = createGunzip();
  gunzip.on("data", (c: Buffer) => chunks.push(c));
  await pipeline(Readable.from(buf), gunzip);
  return Buffer.concat(chunks).toString("utf-8");
}

/** Parses CSV text into an array of records keyed by header name. */
function parseCsv<T>(text: string): Promise<T[]> {
  return new Promise((resolve, reject) => {
    parse(
      text,
      { columns: true, skip_empty_lines: true, trim: true },
      (err, records: T[]) => (err ? reject(err) : resolve(records)),
    );
  });
}

async function importThemes(): Promise<number> {
  console.log("Themes:");
  const rows = await parseCsv<ThemeRow>(await loadCsv("themes"));

  // Themes reference a parent theme, so insert in an order that satisfies the
  // self-relation: roots first, then progressively deeper children.
  const byId = new Map(rows.map((r) => [r.id, r]));
  const inserted = new Set<string>();

  const ready = (r: ThemeRow): boolean =>
    !r.parent_id || inserted.has(r.parent_id) || !byId.has(r.parent_id);

  let pending = [...rows];
  while (pending.length > 0) {
    const wave = pending.filter(ready);
    if (wave.length === 0) {
      // Any leftovers reference a missing parent — insert them as roots.
      wave.push(...pending);
    }
    await prisma.$transaction(
      wave.map((r) =>
        prisma.theme.upsert({
          where: { id: Number(r.id) },
          create: {
            id: Number(r.id),
            name: r.name,
            parentId: byId.has(r.parent_id) ? Number(r.parent_id) : null,
          },
          update: {
            name: r.name,
            parentId: byId.has(r.parent_id) ? Number(r.parent_id) : null,
          },
        }),
      ),
    );
    wave.forEach((r) => inserted.add(r.id));
    pending = pending.filter((r) => !inserted.has(r.id));
  }

  console.log(`  loaded ${inserted.size} themes`);
  return inserted.size;
}

async function importSets(): Promise<number> {
  console.log("Sets:");
  const rows = await parseCsv<SetRow>(await loadCsv("sets"));

  // Guard against sets pointing at a theme id that isn't in themes.csv.
  const themeIds = new Set((await prisma.theme.findMany({ select: { id: true } })).map((t) => t.id));

  let count = 0;
  for (let i = 0; i < rows.length; i += BATCH_SIZE) {
    const batch = rows.slice(i, i + BATCH_SIZE);
    await prisma.$transaction(
      batch.map((r) => {
        const themeId = themeIds.has(Number(r.theme_id)) ? Number(r.theme_id) : 0;
        const data = {
          name: r.name,
          year: Number(r.year) || 0,
          numParts: Number(r.num_parts) || 0,
          imgUrl: r.img_url || null,
          themeId,
        };
        return prisma.set.upsert({
          where: { setNum: r.set_num },
          create: { setNum: r.set_num, ...data },
          update: data,
        });
      }),
    );
    count += batch.length;
    process.stdout.write(`\r  loaded ${count}/${rows.length} sets`);
  }
  process.stdout.write("\n");
  return count;
}

async function main() {
  const start = Date.now();
  console.log("Importing LEGO catalogue from Rebrickable...\n");

  // Ensure a placeholder theme exists for sets with an unknown/missing theme.
  await prisma.theme.upsert({
    where: { id: 0 },
    create: { id: 0, name: "(Unknown)", parentId: null },
    update: {},
  });

  await importThemes();
  const sets = await importSets();

  const secs = ((Date.now() - start) / 1000).toFixed(1);
  console.log(`\nDone. ${sets} sets in the catalogue (${secs}s).`);
}

main()
  .catch((err) => {
    console.error("\nImport failed:", err);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
