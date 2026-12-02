import { HeadlineTooltip } from "@/components/announcements/HeadlineTooltip";
import type { BseAnnouncement } from "@/types/bseAnnouncement";
import { getAnnouncementKey } from "@/utils/announcementSync";
import {
  formatAppDateTime,
  formatBseDateTime,
  truncateWords,
} from "@/utils/bseAnnouncement";

/* Action column helpers temporarily unused — restore with Action column.
import { useState } from "react";
import { AnalyzeModal } from "@/components/announcements/AnalyzeModal";
import { Spinner } from "@/components/ui/Spinner";

function AnalyzeIcon() {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 20 20"
      fill="currentColor"
      className="h-4 w-4"
      aria-hidden="true"
    >
      <path d="M15.98 1.804a1 1 0 00-1.96 0l-.24 1.192a1 1 0 01-.784.785l-1.192.238a1 1 0 000 1.962l1.192.238a1 1 0 01.785.785l.238 1.192a1 1 0 001.962 0l.238-1.192a1 1 0 01.785-.785l1.192-.238a1 1 0 000-1.962l-1.192-.238a1 1 0 01-.785-.785l-.238-1.192zM6.949 6.285a1 1 0 00-1.898 0l-.683 2.051a1 1 0 01-.633.633l-2.051.683a1 1 0 000 1.898l2.051.684a1 1 0 01.633.632l.683 2.051a1 1 0 001.898 0l.683-2.051a1 1 0 01.633-.633l2.051-.683a1 1 0 000-1.898l-2.051-.683a1 1 0 01-.633-.633l-.683-2.051zM13.949 13.285a1 1 0 00-1.898 0l-.184.551a1 1 0 01-.632.633l-.551.183a1 1 0 000 1.898l.551.183a1 1 0 01.633.633l.183.551a1 1 0 001.898 0l.184-.551a1 1 0 01.632-.633l.551-.183a1 1 0 000-1.898l-.551-.184a1 1 0 01-.633-.632l-.183-.551z" />
    </svg>
  );
}

const stickyActionHeaderClass =
  "sticky top-0 right-0 z-40 bg-slate-50 px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-slate-600 shadow-[-4px_0_8px_-4px_rgba(15,23,42,0.12)]";

const stickyActionCellClass =
  "sticky right-0 z-10 bg-white px-4 py-3 shadow-[-4px_0_8px_-4px_rgba(15,23,42,0.08)] group-hover:bg-slate-50";
*/

type AnnouncementsTableProps = {
  announcements: BseAnnouncement[];
  newRecordKeys?: Set<string>;
};

function TimestampCell({ epochMs }: { epochMs?: number }) {
  if (epochMs === undefined) {
    return (
      <td className="whitespace-nowrap px-4 py-3 text-sm text-slate-400">—</td>
    );
  }

  const { date, time } = formatAppDateTime(epochMs);

  return (
    <td className="whitespace-nowrap px-4 py-3 text-sm">
      <div className="font-medium text-slate-800">{date}</div>
      <div className="text-xs text-slate-500">{time}</div>
    </td>
  );
}

export function AnnouncementsTable({
  announcements,
  newRecordKeys = new Set(),
}: AnnouncementsTableProps) {
  /* Action/Analyze temporarily unused — restore with Action column.
  const [selectedRecord, setSelectedRecord] = useState<BseAnnouncement | null>(
    null,
  );
  const [analyzingKey, setAnalyzingKey] = useState<string | null>(null);

  const handleAnalyze = (record: BseAnnouncement, rowKey: string) => {
    setAnalyzingKey(rowKey);
    setSelectedRecord(record);
  };

  const handleCloseModal = () => {
    setSelectedRecord(null);
    setAnalyzingKey(null);
  };
  */

  if (announcements.length === 0) {
    return (
      <div className="rounded-xl border border-slate-200 bg-white px-6 py-16 text-center shadow-sm">
        <p className="text-base font-medium text-slate-700">
          No corporate announcements found.
        </p>
        <p className="mt-1 text-sm text-slate-500">
          Waiting for the next update from BSE…
        </p>
      </div>
    );
  }

  return (
    <>
      <div className="flex h-full min-h-0 flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
        <div className="min-h-0 flex-1 overflow-auto">
          <table className="min-w-[1300px] w-full border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50">
                <th className="sticky top-0 z-20 bg-slate-50 px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-slate-600">
                  Scrip Code
                </th>
                <th className="sticky top-0 z-20 bg-slate-50 px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-slate-600">
                  Company
                </th>
                <th className="sticky top-0 z-20 bg-slate-50 px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-slate-600">
                  Date &amp; Time
                </th>
                <th className="sticky top-0 z-20 bg-slate-50 px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-slate-600">
                  API Response Date &amp; Time
                </th>
                <th className="sticky top-0 z-20 bg-slate-50 px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-slate-600">
                  UI Display Date &amp; Time
                </th>
                <th className="sticky top-0 z-20 min-w-[260px] bg-slate-50 px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-slate-600">
                  Headline
                </th>
                <th className="sticky top-0 z-20 bg-slate-50 px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-slate-600">
                  Descriptor
                </th>
                <th className="sticky top-0 z-20 bg-slate-50 px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-slate-600">
                  View PDF
                </th>
                {/* Action column temporarily hidden — restore by uncommenting.
                <th className={stickyActionHeaderClass}>Action</th>
                */}
              </tr>
            </thead>
            <tbody>
              {announcements.map((record) => {
                const rowKey = getAnnouncementKey(record);
                const isNew = newRecordKeys.has(rowKey);
                const { date, time } = formatBseDateTime(record.DT_TM);
                const { display, isTruncated } = truncateWords(
                  record.HeadLine,
                  30,
                );

                return (
                  <tr
                    key={rowKey}
                    className={`group border-b border-slate-100 transition-colors last:border-b-0 hover:bg-slate-50 ${
                      isNew
                        ? "animate-[highlight-fade_4s_ease-out] bg-emerald-50/80"
                        : ""
                    }`}
                  >
                    <td className="whitespace-nowrap px-4 py-3 text-sm font-medium text-slate-900">
                      <div className="flex items-center gap-2">
                        {isNew && (
                          <span className="rounded bg-emerald-600 px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide text-white">
                            New
                          </span>
                        )}
                        {record.SCRIP_CD}
                      </div>
                    </td>
                    <td className="min-w-[180px] px-4 py-3 text-sm text-slate-800">
                      {record.CompanyName}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-sm">
                      <div className="font-medium text-slate-800">{date}</div>
                      {time && (
                        <div className="text-xs text-slate-500">{time}</div>
                      )}
                    </td>
                    <TimestampCell epochMs={record.apiResponseAt} />
                    <TimestampCell epochMs={record.uiDisplayAt} />
                    <td className="min-w-[260px] max-w-sm px-4 py-3 text-sm text-slate-700">
                      {isTruncated ? (
                        <HeadlineTooltip headline={record.HeadLine}>
                          <span>{display}</span>
                        </HeadlineTooltip>
                      ) : (
                        <span>{display}</span>
                      )}
                    </td>
                    <td className="min-w-[160px] px-4 py-3 text-sm text-slate-700">
                      {record.Descriptor?.trim() || "—"}
                    </td>
                    <td className="min-w-[120px] whitespace-nowrap px-4 py-3 text-sm text-slate-700">
                      {record.ATTACHMENTURL?.trim() ? (
                        <a
                          href={record.ATTACHMENTURL.trim()}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 transition hover:border-slate-400 hover:bg-slate-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600"
                        >
                          View PDF
                        </a>
                      ) : (
                        "—"
                      )}
                    </td>
                    {/* Action column temporarily hidden — restore by uncommenting.
                    <td
                      className={`${stickyActionCellClass} ${isNew ? "bg-emerald-50/80 group-hover:bg-emerald-50" : ""}`}
                    >
                      <button
                        type="button"
                        onClick={() => handleAnalyze(record, rowKey)}
                        disabled={analyzingKey === rowKey}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-blue-200 bg-blue-50 px-3 py-1.5 text-xs font-semibold text-blue-700 transition hover:border-blue-300 hover:bg-blue-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 disabled:cursor-not-allowed disabled:opacity-60"
                      >
                        {analyzingKey === rowKey ? (
                          <>
                            <Spinner className="h-3.5 w-3.5 text-blue-700" />
                            Analyzing…
                          </>
                        ) : (
                          <>
                            <AnalyzeIcon />
                            Analyze
                          </>
                        )}
                      </button>
                    </td>
                    */}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Action/Analyze temporarily unused — restore with Action column.
      <AnalyzeModal record={selectedRecord} onClose={handleCloseModal} />
      */}
    </>
  );
}
