"use client";

import { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import { ArrowLeft, Loader2, AlertCircle } from "lucide-react";
import { Button } from "@/components/ui/button";

interface ReportData {
  id: string;
  name: string;
  excel_name: string;
  status: string;
  created_at: string;
  report_html: string;
}

export default function ReportDetailPage() {
  const params = useParams();
  const router = useRouter();
  const [report, setReport] = useState<ReportData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const fetchReport = async () => {
      try {
        const res = await fetch(`/api/reports/${params.id}`);
        const data = await res.json();
        if (!res.ok) {
          setError(data.error || "获取报告失败");
        } else {
          setReport(data);
        }
      } catch {
        setError("网络请求失败");
      } finally {
        setLoading(false);
      }
    };

    if (params.id) {
      fetchReport();
    }
  }, [params.id]);

  if (loading) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-slate-50 to-slate-100 flex items-center justify-center">
        <div className="text-center">
          <Loader2 className="w-8 h-8 animate-spin text-indigo-500 mx-auto mb-3" />
          <p className="text-sm text-slate-500">正在加载报告...</p>
        </div>
      </div>
    );
  }

  if (error || !report) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-slate-50 to-slate-100 flex items-center justify-center">
        <div className="text-center">
          <AlertCircle className="w-10 h-10 text-red-400 mx-auto mb-3" />
          <p className="text-sm text-slate-600">
            {error || "报告不存在"}
          </p>
          <Button
            variant="outline"
            className="mt-4"
            onClick={() => router.push("/")}
          >
            返回首页
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 to-slate-100">
      {/* Header */}
      <header className="border-b bg-white/80 backdrop-blur-sm sticky top-0 z-10">
        <div className="max-w-5xl mx-auto px-6 py-3 flex items-center gap-3">
          <Button
            variant="ghost"
            size="sm"
            className="gap-1.5 text-slate-600"
            onClick={() => router.push("/")}
          >
            <ArrowLeft className="w-4 h-4" />
            返回列表
          </Button>
          <div className="h-4 w-px bg-slate-200" />
          <div className="min-w-0 flex-1">
            <h1 className="text-sm font-medium text-slate-900 truncate">
              {report.name}
            </h1>
            <p className="text-xs text-slate-400">
              源文件: {report.excel_name}
            </p>
          </div>
        </div>
      </header>

      {/* Report Content */}
      <div className="max-w-5xl mx-auto px-6 py-6">
        <div className="bg-white rounded-xl shadow-sm border border-slate-200 overflow-hidden">
          <div
            className="prose prose-slate max-w-none p-8"
            dangerouslySetInnerHTML={{ __html: report.report_html }}
          />
        </div>
      </div>
    </div>
  );
}
