"use client";

import { Download, Receipt } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import type { CheckReport } from "@/lib/checker/types";
import { cn } from "@/lib/utils";
import { CompositionCard } from "./composition-view";
import { ms, PROTOCOL_LABEL, TONE_CLASS, type Tone } from "./format";
import { ScoreRing } from "./score-ring";

export function ReportView({ report }: { report: CheckReport }) {
  const billSummary = report.composition?.cases.find((r) => r.id === "bill_summary" && r.status !== "skip") ?? null;
  const tone: Tone = report.overall.level === "unknown" ? "muted" : report.overall.level;
  const download = () => {
    const blob = new Blob([JSON.stringify(report, null, 2)], { type: "application/json" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `llm-check-${report.target.model}-${report.startedAt.slice(0, 19).replace(/[:T]/g, "-")}.json`;
    a.click();
    URL.revokeObjectURL(a.href);
  };

  return (
    <div className="space-y-4">
      <Card>
        <CardContent className="space-y-5">
          <div className="flex flex-col gap-5 sm:flex-row sm:items-center">
            <ScoreRing score={report.overall.score} tone={tone} label="综合评分" />
            <div className="min-w-0 flex-1 space-y-2">
              <div className="flex flex-wrap items-center gap-2.5">
                <h2 className="font-mono text-xl font-bold">{report.target.model}</h2>
                <Badge variant="outline" className={cn("border text-sm", TONE_CLASS[tone])}>
                  {tone === "good" ? "可信" : tone === "warn" ? "存疑" : tone === "bad" ? "高风险" : "信息不足"}
                </Badge>
              </div>
              <p className="text-[15px] leading-relaxed text-foreground/85">{report.overall.summary}</p>
              <div className="flex flex-wrap gap-x-4 gap-y-1 text-[13px] text-muted-foreground">
                <span>目标：{report.target.host}</span>
                <span>
                  协议：{PROTOCOL_LABEL[report.target.protocol]}（
                  {{ explicit: "显式选择", url: "按 URL 推断", auto: "自动识别" }[report.protocolDetection.source]}
                  {report.protocolDetection.locked ? "，已锁定" : ""}）
                </span>
                <span>{report.totals.requests} 次请求 · {ms(report.totals.durationMs)}</span>
              </div>
            </div>
            <Button variant="outline" size="sm" onClick={download} className="self-start">
              <Download className="size-4" /> 导出 JSON
            </Button>
          </div>
          {billSummary && (
            <div className="flex items-center gap-2 rounded-lg border border-primary/25 bg-primary/5 px-3.5 py-2.5 text-sm font-medium">
              <Receipt className="size-4 shrink-0 text-primary" />
              {billSummary.summary}
            </div>
          )}
        </CardContent>
      </Card>
      {report.composition && <CompositionCard c={report.composition} />}
      <p className="text-[13px] leading-relaxed text-muted-foreground">
        综合评分取渠道成分得分；检出关键问题时最高为 40 分，证据不足时不显示综合评分。
      </p>
    </div>
  );
}
