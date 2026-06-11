import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { prisma } from "@/lib/db";

type Params = Promise<{ setNum: string }>;

async function getSet(setNum: string) {
  return prisma.set.findUnique({
    where: { setNum: decodeURIComponent(setNum) },
    include: { theme: { include: { parent: true } } },
  });
}

export async function generateMetadata({ params }: { params: Params }): Promise<Metadata> {
  const { setNum } = await params;
  const set = await getSet(setNum);
  if (!set) return { title: "Set not found — brikbak" };
  return {
    title: `${set.name} (${set.setNum}) — brikbak`,
    description: `${set.name}, a ${set.year} LEGO ${set.theme.name} set with ${set.numParts} parts.`,
  };
}

export default async function SetDetailPage({ params }: { params: Params }) {
  const { setNum } = await params;
  const set = await getSet(setNum);
  if (!set) notFound();

  const parent = set.theme.parent;

  return (
    <>
      <nav className="crumbs">
        <Link href="/">Catalogue</Link>
        <span>/</span>
        {parent && (
          <>
            <Link href={`/?theme=${parent.id}`}>{parent.name}</Link>
            <span>/</span>
          </>
        )}
        <Link href={`/?theme=${set.theme.id}`}>{set.theme.name}</Link>
      </nav>

      <article className="detail">
        <div className="detail-img">
          {set.imgUrl ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={set.imgUrl} alt={set.name} />
          ) : (
            <span className="no-img" aria-hidden style={{ fontSize: "4rem" }}>
              🧱
            </span>
          )}
        </div>

        <div>
          <h1>{set.name}</h1>
          <div className="set-num">{set.setNum}</div>

          <table className="spec-table">
            <tbody>
              <tr>
                <th>Year released</th>
                <td>{set.year || "Unknown"}</td>
              </tr>
              <tr>
                <th>Theme</th>
                <td>
                  <Link href={`/?theme=${set.theme.id}`}>{set.theme.name}</Link>
                  {parent && (
                    <>
                      {" "}
                      <span style={{ color: "var(--muted)" }}>
                        (in <Link href={`/?theme=${parent.id}`}>{parent.name}</Link>)
                      </span>
                    </>
                  )}
                </td>
              </tr>
              <tr>
                <th>Piece count</th>
                <td>{set.numParts > 0 ? set.numParts.toLocaleString() : "Unknown"}</td>
              </tr>
              <tr>
                <th>Set number</th>
                <td className="set-num">{set.setNum}</td>
              </tr>
              <tr>
                <th>Rebrickable</th>
                <td>
                  <a
                    href={`https://rebrickable.com/sets/${set.setNum}/`}
                    target="_blank"
                    rel="noreferrer"
                  >
                    View on Rebrickable ↗
                  </a>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </article>
    </>
  );
}
