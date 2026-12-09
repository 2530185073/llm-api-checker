"use client";

import { ChevronDown, Table2 } from "lucide-react";
import { useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import type { CheckReport, MultiReport } from "@/lib/checker/types";
import { cn } from "@/lib/utils";
import { FLAG_LABEL, compositionTone } from "./composition-view";
import { ms, TONE_CLASS, TONE_TEXT, type Tone } from "./format";

const overallTone = (r: CheckReport): Tone => (r.overall.level === "unknown" ? "muted" : r.overall.level);
const levelText = (tone: Tone) => (tone === "good" ? "可信" : tone === "warn" ? "存疑" : tone === "bad" ? "高风险" : "信息不足");

export function ComparisonMatrix({
  report,
  activeModel,
  onPick,
}: {
  report: MultiReport;
  activeModel: string | null;
  onPick: (model: string) => void;
}) {
  const [showTable, setShowTable] = useState(false);
  const reps = report.reports;
  const row = (label: string, cell: (r: CheckReport) => React.ReactNode, shaded = false) => (
    <tr key={label} className={cn(shaded && "bg-muted/25")}>
      <th className="sticky left-0 z-10 min-w-[6.5rem] whitespace-nowrap bg-card px-3.5 py-2.5 text-left text-sm font-medium text-muted-foreground">{label}</th>
      {reps.map((r) => (
        <td key={r.target.model} className="px-3.5 py-2.5 text-center text-[15px] tabular-nums">
          {cell(r)}
        </td>
      ))}
    </tr>
  );
  const score = (v: number | null | undefined, tone: Tone) => <span className={cn("text-base font-semibold", TONE_TEXT[tone])}>{v ?? "—"}</span>;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-lg font-semibold">检测结果总览（{reps.length} 个模型）</h2>
          <p className="text-sm text-muted-foreground">
            点击任意模型卡片查看完整报告
            {report.errors.length ? ` · ${report.errors.length} 个失败` : ""}
          </p>
        </div>
        <Button type="button" variant="outline" size="sm" onClick={() => setShowTable((v) => !v)}>
          <Table2 className="size-4" />
          {showTable ? "收起逐项对比表" : "展开逐项对比表"}
          <ChevronDown className={cn("size-4 transition-transform", showTable && "rotate-180")} />
        </Button>
      </div>

      {/* Prominent Verdict KPI Cards */}
      <div className="grid gap-3.5 sm:grid-cols-2 lg:grid-cols-3">
        {reps.map((r) => {
          const tone = overallTone(r);
          const selected = activeModel === r.target.model;
          return (
            <button
              key={r.target.model}
              type="button"
              onClick={() => onPick(r.target.model)}
              className={cn(
                "group flex flex-col justify-between gap-3 rounded-xl border bg-card p-4 text-left transition-all hover:border-primary/50 hover:shadow-sm",
                selected && "border-primary ring-2 ring-primary/25",
              )}
            >
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="truncate font-mono text-base font-semibold text-foreground group-hover:text-primary">{r.target.model}</div>
                </div>
                <div className="shrink-0 text-right">
                  <div className={cn("text-3xl font-bold leading-none tabular-nums", TONE_TEXT[tone])}>{r.overall.score ?? "—"}</div>
                  <Badge variant="outline" className={cn("mt-1.5 border text-xs", TONE_CLASS[tone])}>
                    {levelText(tone)}
                  </Badge>
                </div>
              </div>

              {r.composition?.flags.length ? (
                <div className="flex flex-wrap gap-1">
                  {r.composition.flags.slice(0, 3).map((f) => (
                    <Badge key={f} variant="destructive" className="text-xs">
                      {FLAG_LABEL[f]}
                    </Badge>
                  ))}
                  {r.composition.flags.length > 3 && (
                    <Badge variant="secondary" className="text-xs">
                      +{r.composition.flags.length - 3}
                    </Badge>
                  )}
                </div>
              ) : (
                <div className="flex items-center justify-between text-[13px] text-muted-foreground">
                  <span>{r.composition ? "未检出关键成分问题" : `请求 ${r.totals.requests} 次`}</span>
                  <span className="font-medium text-primary">{selected ? "已展开详情" : "查看详情 →"}</span>
                </div>
              )}
            </button>
          );
        })}
      </div>

      {/* Expandable Item-by-Item Comparison Table */}
      {showTable && (
        <Card>
          <CardContent className="px-0 sm:px-6">
            <div className="overflow-x-auto">
              <table className="w-full min-w-[560px] border-collapse">
                <thead>
                  <tr className="border-b">
                    <th className="sticky left-0 z-10 bg-card px-3.5 py-2.5 text-left text-sm font-medium text-muted-foreground">指标</th>
                    {reps.map((r) => (
                      <th key={r.target.model} className="px-3.5 py-2.5 text-center">
                        <button type="button" onClick={() => onPick(r.target.model)} className="font-mono text-sm font-semibold text-primary hover:underline">
                          {r.target.model}
                        </button>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {row("综合评分", (r) => score(r.overall.score, overallTone(r)), true)}
                  {row("成分得分", (r) => (r.composition ? score(r.composition.score, compositionTone(r.composition)) : "—"), true)}
                  {row("总耗时", (r) => <span className="text-sm">{ms(r.totals.durationMs)}</span>)}
                  {row("请求数", (r) => <span className="text-sm">{r.totals.requests}</span>)}
                </tbody>
              </table>
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
