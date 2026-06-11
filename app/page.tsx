import Link from "next/link";
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";

const PAGE_SIZE = 24;

type SearchParams = Promise<{
  q?: string;
  theme?: string;
  year?: string;
  page?: string;
}>;

function buildWhere(params: Awaited<SearchParams>): Prisma.SetWhereInput {
  const where: Prisma.SetWhereInput = {};
  if (params.q?.trim()) {
    const q = params.q.trim();
    where.OR = [{ name: { contains: q } }, { setNum: { contains: q } }];
  }
  if (params.theme && Number(params.theme)) {
    where.themeId = Number(params.theme);
  }
  if (params.year && Number(params.year)) {
    where.year = Number(params.year);
  }
  return where;
}

/** Serialises the active filters into a query string for pagination links. */
function pageHref(params: Awaited<SearchParams>, page: number): string {
  const sp = new URLSearchParams();
  if (params.q?.trim()) sp.set("q", params.q.trim());
  if (params.theme) sp.set("theme", params.theme);
  if (params.year) sp.set("year", params.year);
  if (page > 1) sp.set("page", String(page));
  const qs = sp.toString();
  return qs ? `/?${qs}` : "/";
}

export default async function CataloguePage({
  searchParams,
}: {
  searchParams: SearchParams;
}) {
  const params = await searchParams;
  const page = Math.max(1, Number(params.page) || 1);
  const where = buildWhere(params);

  const [total, sets, themes, yearRange] = await Promise.all([
    prisma.set.count({ where }),
    prisma.set.findMany({
      where,
      include: { theme: true },
      orderBy: [{ year: "desc" }, { name: "asc" }],
      skip: (page - 1) * PAGE_SIZE,
      take: PAGE_SIZE,
    }),
    prisma.theme.findMany({ orderBy: { name: "asc" } }),
    prisma.set.aggregate({ _min: { year: true }, _max: { year: true } }),
  ]);

  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const minYear = yearRange._min.year ?? 1949;
  const maxYear = yearRange._max.year ?? new Date().getFullYear();
  const years: number[] = [];
  for (let y = maxYear; y >= minYear; y--) years.push(y);

  return (
    <>
      <form className="filters" method="get">
        <label>
          Search
          <input
            type="search"
            name="q"
            placeholder="Set name or number…"
            defaultValue={params.q ?? ""}
          />
        </label>
        <label>
          Theme
          <select name="theme" defaultValue={params.theme ?? ""}>
            <option value="">All themes</option>
            {themes.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name}
              </option>
            ))}
          </select>
        </label>
        <label>
          Year
          <select name="year" defaultValue={params.year ?? ""}>
            <option value="">Any year</option>
            {years.map((y) => (
              <option key={y} value={y}>
                {y}
              </option>
            ))}
          </select>
        </label>
        <div className="actions">
          <button className="btn" type="submit">
            Filter
          </button>
          <Link className="btn secondary" href="/">
            Reset
          </Link>
        </div>
      </form>

      <p className="result-meta">
        {total.toLocaleString()} {total === 1 ? "set" : "sets"} found
        {totalPages > 1 ? ` · page ${page} of ${totalPages}` : ""}
      </p>

      {sets.length === 0 ? (
        <div className="empty">
          No sets match these filters. Try broadening your search.
        </div>
      ) : (
        <div className="set-grid">
          {sets.map((set) => (
            <Link key={set.setNum} href={`/sets/${set.setNum}`} className="set-card">
              <div className="set-thumb">
                {set.imgUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={set.imgUrl} alt={set.name} loading="lazy" />
                ) : (
                  <span className="no-img" aria-hidden>
                    🧱
                  </span>
                )}
              </div>
              <div className="set-body">
                <span className="set-name">{set.name}</span>
                <span className="set-meta">
                  <span className="set-num">{set.setNum}</span>
                  <span>·</span>
                  <span>{set.year}</span>
                </span>
                <span className="set-meta">
                  <span>{set.theme.name}</span>
                  {set.numParts > 0 && (
                    <>
                      <span>·</span>
                      <span>{set.numParts.toLocaleString()} parts</span>
                    </>
                  )}
                </span>
              </div>
            </Link>
          ))}
        </div>
      )}

      {totalPages > 1 && (
        <nav className="pagination">
          {page > 1 ? (
            <Link className="btn secondary" href={pageHref(params, page - 1)}>
              ← Previous
            </Link>
          ) : (
            <span className="btn secondary" aria-disabled style={{ opacity: 0.4 }}>
              ← Previous
            </span>
          )}
          <span className="page-info">
            Page {page} of {totalPages}
          </span>
          {page < totalPages ? (
            <Link className="btn secondary" href={pageHref(params, page + 1)}>
              Next →
            </Link>
          ) : (
            <span className="btn secondary" aria-disabled style={{ opacity: 0.4 }}>
              Next →
            </span>
          )}
        </nav>
      )}
    </>
  );
}
