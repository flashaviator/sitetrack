import { activityLine, crewHeading, type DayCrew } from "@/lib/siteday";

/** Crews in the site's own format: "1. 4 Workers – L05, E3" then one line per activity. */
export function CrewList({ crews }: { crews: DayCrew[] }) {
  return (
    <ol className="space-y-4">
      {crews.map((c, i) => {
        const h = crewHeading(c);
        return (
          <li key={i}>
            <div className="font-semibold"><span className="me-2 tabular-nums text-stone-500">{i + 1}.</span>{h.title}</div>
            {!!c.activities.length && (
              <ul className="mt-1 space-y-0.5 ps-7 text-sm">
                {c.activities.map((a, j) => (
                  <li key={j} className="list-disc marker:text-stone-500">{activityLine(a, h.perActivityPlace)}</li>
                ))}
              </ul>
            )}
          </li>
        );
      })}
    </ol>
  );
}
