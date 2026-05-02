"use client";

import { useState, useCallback, useRef, useEffect } from "react";
import {
  Upload,
  FileSpreadsheet,
  Sparkles,
  Loader2,
  X,
  Search,
  AlertTriangle,
  Trash2,
  ChevronDown,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import Link from "next/link";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

const MODEL_OPTIONS: { label: string; value: string }[] = [
  { label: "默认模型（豆包）", value: "doubao-seed-2-0-pro-260215" },
  { label: "Kimi2.6", value: "kimi-k2.6" },
  { label: "DeepSeekV4", value: "deepseek-v3-2-251201" },
  { label: "GLM5.1", value: "glm-5-0-260211" },
  { label: "GPT5.5", value: "qwen-3-5-plus-260215" },
];

interface ReportItem {
  id: string;
  name: string;
  excel_name: string;
  status: string;
  created_at: string;
}

interface GeneratingItem {
  excelName: string;
  status: "generating" | "done" | "error";
  error?: string;
}

interface ErrorEntry {
  id: string;
  time: string;
  source: string;
  message: string;
  expanded?: boolean;
}

let errorIdCounter = 0;

export default function HomePage() {
  const [files, setFiles] = useState<File[]>([]);
  const [prompt, setPrompt] = useState("");
  const [selectedModel, setSelectedModel] = useState(MODEL_OPTIONS[0].value);
  const [isGenerating, setIsGenerating] = useState(false);
  const [generatingItems, setGeneratingItems] = useState<GeneratingItem[]>([]);
  const [reports, setReports] = useState<ReportItem[]>([]);
  const [loadingReports, setLoadingReports] = useState(true);
  const [dateFilter, setDateFilter] = useState("");
  const [nameFilter, setNameFilter] = useState("");
  const [showProgress, setShowProgress] = useState(false);
  const [errors, setErrors] = useState<ErrorEntry[]>([]);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [deleting, setDeleting] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const errorListRef = useRef<HTMLDivElement>(null);

  const addError = useCallback((source: string, message: string) => {
    const entry: ErrorEntry = {
      id: `err_${++errorIdCounter}`,
      time: new Date().toLocaleString("zh-CN", {
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit",
      }),
      source,
      message,
    };
    setErrors((prev) => [entry, ...prev]);
    // Auto-scroll to bottom of error list
    setTimeout(() => {
      errorListRef.current?.scrollTo({ top: 0, behavior: "smooth" });
    }, 50);
  }, []);

  const clearErrors = useCallback(() => {
    setErrors([]);
  }, []);

  const fetchReports = useCallback(async () => {
    setLoadingReports(true);
    try {
      const params = new URLSearchParams();
      if (dateFilter) params.set("date", dateFilter);
      if (nameFilter.trim()) params.set("name", nameFilter.trim());
      const search = params.toString() ? `?${params.toString()}` : "";
      const res = await fetch(`/api/reports${search}`);
      const data = await res.json();
      if (res.ok) {
        if (data.reports) {
          setReports(data.reports);
          setSelectedIds(new Set());
        }
      } else {
        addError("查询报告列表", data.error || `请求失败 (HTTP ${res.status})`);
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : "网络请求失败";
      addError("查询报告列表", msg);
    } finally {
      setLoadingReports(false);
    }
  }, [dateFilter, nameFilter, addError]);

  // Load reports on mount
  const initialFetchRef = useRef(false);
  useEffect(() => {
    if (!initialFetchRef.current) {
      initialFetchRef.current = true;
      fetchReports();
    }
  }, [fetchReports]);

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const selected = e.target.files;
    if (!selected) return;
    const newFiles = Array.from(selected).filter(
      (f) =>
        f.name.endsWith(".xlsx") ||
        f.name.endsWith(".xls") ||
        f.name.endsWith(".csv")
    );
    if (newFiles.length < selected.length) {
      addError("文件上传", `${selected.length - newFiles.length} 个文件格式不支持，已自动过滤（仅支持 .xlsx/.xls/.csv）`);
    }
    setFiles((prev) => {
      const existingNames = new Set(prev.map((f) => f.name));
      const unique = newFiles.filter((f) => !existingNames.has(f.name));
      return [...prev, ...unique];
    });
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    const dropped = Array.from(e.dataTransfer.files).filter(
      (f) =>
        f.name.endsWith(".xlsx") ||
        f.name.endsWith(".xls") ||
        f.name.endsWith(".csv")
    );
    setFiles((prev) => {
      const existingNames = new Set(prev.map((f) => f.name));
      const unique = dropped.filter((f) => !existingNames.has(f.name));
      return [...prev, ...unique];
    });
  };

  const handleDragOver = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
  };

  const removeFile = (index: number) => {
    setFiles((prev) => prev.filter((_, i) => i !== index));
  };

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  };

  const toggleSelectAll = () => {
    if (selectedIds.size === reports.length) {
      setSelectedIds(new Set());
    } else {
      setSelectedIds(new Set(reports.map((r) => r.id)));
    }
  };

  const handleDeleteSingle = async (id: string, name: string) => {
    if (!confirm(`确定要删除报告「${name}」吗？此操作不可恢复。`)) return;
    try {
      const res = await fetch(`/api/reports/${id}`, { method: "DELETE" });
      const text = await res.text();
      let data: { success?: boolean; error?: string };
      try {
        data = JSON.parse(text);
      } catch {
        addError(`删除报告 - ${name}`, `服务器返回异常 (HTTP ${res.status})，响应内容: ${text || "(空)"}`);
        return;
      }
      if (res.ok && data.success) {
        setSelectedIds((prev) => {
          const next = new Set(prev);
          next.delete(id);
          return next;
        });
        fetchReports();
      } else {
        addError(`删除报告 - ${name}`, data.error || `删除失败 (HTTP ${res.status})`);
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : "网络请求失败";
      addError(`删除报告 - ${name}`, `请求异常: ${msg}`);
    }
  };

  const handleDeleteBatch = async () => {
    if (selectedIds.size === 0) return;
    if (!confirm(`确定要删除选中的 ${selectedIds.size} 个报告吗？此操作不可恢复。`)) return;
    setDeleting(true);
    try {
      const res = await fetch("/api/reports/batch-delete", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ids: Array.from(selectedIds) }),
      });
      const text = await res.text();
      let data: { success?: boolean; error?: string; deletedCount?: number };
      try {
        data = JSON.parse(text);
      } catch {
        addError("批量删除报告", `服务器返回异常 (HTTP ${res.status})，响应内容: ${text || "(空)"}`);
        return;
      }
      if (res.ok && data.success) {
        setSelectedIds(new Set());
        fetchReports();
      } else {
        addError("批量删除报告", data.error || `删除失败 (HTTP ${res.status})`);
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : "网络请求失败";
      addError("批量删除报告", `请求异常: ${msg}，请检查网络连接后重试`);
    } finally {
      setDeleting(false);
    }
  };

  const handleGenerate = async () => {
    if (files.length === 0 || !prompt.trim()) return;
    setIsGenerating(true);
    setShowProgress(true);

    const items: GeneratingItem[] = files.map((f) => ({
      excelName: f.name,
      status: "generating" as const,
    }));
    setGeneratingItems(items);

    const reportIds: string[] = [];

    // 逐个提交，后端立即返回 report_id，后台异步生成
    for (let i = 0; i < files.length; i++) {
      try {
        const formData = new FormData();
        formData.append("file", files[i]);
        formData.append("prompt", prompt.trim());
        formData.append("model", selectedModel);

        const res = await fetch("/api/generate-report", {
          method: "POST",
          body: formData,
        });

        const responseText = await res.text();
        let data: { success?: boolean; error?: string; report_id?: string; report_name?: string; status?: string };
        try {
          data = JSON.parse(responseText);
        } catch {
          const preview = responseText.substring(0, 200);
          throw new Error(
            `服务器返回非JSON响应 (HTTP ${res.status})，响应前200字符: ${preview}`
          );
        }

        if (res.ok && data.success && data.report_id) {
          reportIds.push(data.report_id);
        } else {
          const errorMsg = data.error || `提交失败 (HTTP ${res.status})`;
          setGeneratingItems((prev) =>
            prev.map((item, idx) =>
              idx === i ? { ...item, status: "error", error: errorMsg } : item
            )
          );
          addError(`生成报告 - ${files[i].name}`, errorMsg);
        }
      } catch (err) {
        const msg = err instanceof Error ? err.message : "网络请求失败";
        setGeneratingItems((prev) =>
          prev.map((item, idx) =>
            idx === i ? { ...item, status: "error", error: msg } : item
          )
        );
        addError(`生成报告 - ${files[i].name}`, msg);
      }
    }

    // 刷新报告列表，显示 generating 状态
    fetchReports();

    // 轮询检查所有报告是否完成
    if (reportIds.length > 0) {
      const pollInterval = setInterval(async () => {
        try {
          const res = await fetch("/api/reports");
          const text = await res.text();
          let data: { reports: Array<{ id: string; status: string }> };
          try {
            data = JSON.parse(text);
          } catch {
            return;
          }

          const reports = data.reports || [];
          const allDone = reportIds.every((rid) => {
            const report = reports.find((r) => r.id === rid);
            return report && (report.status === "completed" || report.status === "failed");
          });

          // 更新每个文件的生成状态
          for (let i = 0; i < reportIds.length; i++) {
            const report = reports.find((r) => r.id === reportIds[i]);
            if (report?.status === "completed") {
              setGeneratingItems((prev) =>
                prev.map((item, idx) =>
                  idx === i ? { ...item, status: "done" } : item
                )
              );
            } else if (report?.status === "failed") {
              setGeneratingItems((prev) =>
                prev.map((item, idx) =>
                  idx === i ? { ...item, status: "error", error: "报告生成失败，请查看报错区域" } : item
                )
              );
              addError(`生成报告 - ${files[i].name}`, "报告生成失败，后端处理异常");
            }
          }

          // 刷新列表
          fetchReports();

          if (allDone) {
            clearInterval(pollInterval);
            setIsGenerating(false);
          }
        } catch {
          // 轮询失败，静默重试
        }
      }, 5000); // 每5秒轮询一次

      // 安全兜底：最多轮询30分钟
      setTimeout(() => clearInterval(pollInterval), 30 * 60 * 1000);
    } else {
      setIsGenerating(false);
    }

    setFiles([]);
    setPrompt("");
  };

  const formatDate = (dateStr: string) => {
    const d = new Date(dateStr);
    return d.toLocaleString("zh-CN", {
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
    });
  };

  const allDone =
    generatingItems.length > 0 &&
    generatingItems.every((item) => item.status !== "generating");

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 to-slate-100">
      {/* Header */}
      <header className="border-b bg-white/80 backdrop-blur-sm sticky top-0 z-10">
        <div className="max-w-5xl mx-auto px-6 py-4 flex items-center gap-3">
          <div className="w-9 h-9 rounded-lg bg-gradient-to-br from-indigo-500 to-purple-600 flex items-center justify-center">
            <FileSpreadsheet className="w-5 h-5 text-white" />
          </div>
          <div>
            <h1 className="text-lg font-bold text-slate-900">
              二奢C2P私域顾问聊天记录分析系统
            </h1>
            <p className="text-xs text-slate-500">
              上传Excel聊天记录，AI智能分析生成专业报告
            </p>
          </div>
        </div>
      </header>

      <main className="max-w-5xl mx-auto px-6 py-8 space-y-8">
        {/* Upload & Prompt Section */}
        <Card className="shadow-sm border-slate-200">
          <CardContent className="p-6 space-y-5">
            {/* Upload Area */}
            <div>
              <Label className="text-sm font-medium text-slate-700 mb-2 block">
                上传Excel文件
              </Label>
              <div
                onDrop={handleDrop}
                onDragOver={handleDragOver}
                onClick={() => fileInputRef.current?.click()}
                className="border-2 border-dashed border-slate-300 rounded-xl p-8 text-center cursor-pointer hover:border-indigo-400 hover:bg-indigo-50/30 transition-colors"
              >
                <Upload className="w-10 h-10 text-slate-400 mx-auto mb-3" />
                <p className="text-sm text-slate-600 font-medium">
                  点击或拖拽上传Excel文件
                </p>
                <p className="text-xs text-slate-400 mt-1">
                  支持 .xlsx / .xls / .csv 格式，可批量上传
                </p>
                <input
                  ref={fileInputRef}
                  type="file"
                  multiple
                  accept=".xlsx,.xls,.csv"
                  onChange={handleFileSelect}
                  className="hidden"
                />
              </div>
            </div>

            {/* File List */}
            {files.length > 0 && (
              <div className="space-y-2">
                <Label className="text-sm font-medium text-slate-700">
                  已选择 {files.length} 个文件
                </Label>
                <div className="space-y-1.5 max-h-40 overflow-y-auto">
                  {files.map((file, idx) => (
                    <div
                      key={file.name + idx}
                      className="flex items-center gap-2 bg-slate-50 rounded-lg px-3 py-2 text-sm"
                    >
                      <FileSpreadsheet className="w-4 h-4 text-indigo-500 shrink-0" />
                      <span className="text-slate-700 truncate flex-1">
                        {file.name}
                      </span>
                      <span className="text-xs text-slate-400 shrink-0">
                        {(file.size / 1024).toFixed(1)} KB
                      </span>
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          removeFile(idx);
                        }}
                        className="text-slate-400 hover:text-red-500 shrink-0"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Model Selection */}
            <div>
              <Label className="text-sm font-medium text-slate-700 mb-2 block">
                模型选择
              </Label>
              <Select value={selectedModel} onValueChange={setSelectedModel}>
                <SelectTrigger className="w-full h-10 text-sm">
                  <SelectValue placeholder="选择模型" />
                </SelectTrigger>
                <SelectContent>
                  {MODEL_OPTIONS.map((opt) => (
                    <SelectItem key={opt.value} value={opt.value}>
                      {opt.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            {/* Prompt Input */}
            <div>
              <Label className="text-sm font-medium text-slate-700 mb-2 block">
                分析提示词
              </Label>
              <Textarea
                placeholder="请输入您希望如何分析上传的Excel聊天记录的要求，例如：分析每位顾问的回复效率、客户满意度趋势、常见问题分类..."
                value={prompt}
                onChange={(e) => setPrompt(e.target.value)}
                className="min-h-[100px] resize-none"
              />
            </div>

            {/* Generate Button */}
            <Button
              onClick={handleGenerate}
              disabled={isGenerating || files.length === 0 || !prompt.trim()}
              className="w-full bg-gradient-to-r from-indigo-500 to-purple-600 hover:from-indigo-600 hover:to-purple-700 text-white h-11 text-sm font-medium"
            >
              {isGenerating ? (
                <>
                  <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                  正在生成报告...
                </>
              ) : (
                <>
                  <Sparkles className="w-4 h-4 mr-2" />
                  生成报告
                </>
              )}
            </Button>

            {/* Error Display Area */}
            {errors.length > 0 && (
              <div className="rounded-xl border border-red-200 bg-red-50/60 overflow-hidden">
                <div className="flex items-center justify-between px-4 py-2.5 border-b border-red-200 bg-red-50">
                  <div className="flex items-center gap-2 text-red-700">
                    <AlertTriangle className="w-4 h-4" />
                    <span className="text-sm font-medium">
                      错误信息 ({errors.length})
                    </span>
                  </div>
                  <Button
                    variant="ghost"
                    size="sm"
                    className="h-6 px-2 text-xs text-red-500 hover:text-red-700 hover:bg-red-100"
                    onClick={clearErrors}
                  >
                    清除全部
                  </Button>
                </div>
                <div
                  ref={errorListRef}
                  className="max-h-48 overflow-y-auto divide-y divide-red-100"
                >
                  {errors.map((entry) => {
                    const isLong = entry.message.length > 120;
                    const displayMsg =
                      isLong && !entry.expanded
                        ? entry.message.slice(0, 120) + "..."
                        : entry.message;
                    return (
                      <div
                        key={entry.id}
                        className="px-4 py-2.5 flex items-start gap-3 text-sm"
                      >
                        <AlertTriangle className="w-3.5 h-3.5 text-red-400 mt-0.5 shrink-0" />
                        <div className="flex-1 min-w-0">
                          <div className="flex items-center gap-2 mb-0.5">
                            <span className="text-xs font-medium text-red-600 bg-red-100 px-1.5 py-0.5 rounded">
                              {entry.source}
                            </span>
                            <span className="text-xs text-red-400">
                              {entry.time}
                            </span>
                          </div>
                          <p className="text-red-700 text-xs leading-relaxed break-all whitespace-pre-wrap">
                            {displayMsg}
                          </p>
                          {isLong && (
                            <button
                              onClick={() =>
                                setErrors((prev) =>
                                  prev.map((e) =>
                                    e.id === entry.id
                                      ? { ...e, expanded: !e.expanded }
                                      : e
                                  )
                                )
                              }
                              className="text-xs text-red-500 hover:text-red-700 underline mt-0.5"
                            >
                              {entry.expanded ? "收起" : "展开全部"}
                            </button>
                          )}
                        </div>
                        <button
                          onClick={() =>
                            setErrors((prev) =>
                              prev.filter((e) => e.id !== entry.id)
                            )
                          }
                          className="text-red-300 hover:text-red-500 shrink-0 mt-0.5"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </CardContent>
        </Card>

        {/* Report List Section */}
        <Card className="shadow-sm border-slate-200">
          <CardContent className="p-6">
            <h2 className="text-base font-semibold text-slate-900 mb-4">
              分析报告列表
            </h2>

            {/* Search Bar */}
            <div className="flex flex-wrap items-end gap-3 mb-4 pb-4 border-b border-slate-100">
              <div className="flex-1 min-w-[200px]">
                <Label className="text-xs font-medium text-slate-500 mb-1.5 block">
                  报告名称
                </Label>
                <Input
                  type="text"
                  value={nameFilter}
                  onChange={(e) => setNameFilter(e.target.value)}
                  placeholder="输入报告名称模糊搜索"
                  className="h-9 text-sm"
                  onKeyDown={(e) => {
                    if (e.key === "Enter") fetchReports();
                  }}
                />
              </div>
              <div className="w-44">
                <Label className="text-xs font-medium text-slate-500 mb-1.5 block">
                  生成日期
                </Label>
                <Input
                  type="date"
                  value={dateFilter}
                  onChange={(e) => setDateFilter(e.target.value)}
                  className="h-9 text-sm"
                />
              </div>
              <div className="flex items-center gap-1.5">
                <Button
                  onClick={fetchReports}
                  className="h-9 px-4 text-sm bg-indigo-500 hover:bg-indigo-600"
                >
                  <Search className="w-3.5 h-3.5 mr-1.5" />
                  查询
                </Button>
                {(nameFilter || dateFilter) && (
                  <Button
                    variant="ghost"
                    size="sm"
                    className="h-9 px-2 text-xs text-slate-500"
                    onClick={() => {
                      setNameFilter("");
                      setDateFilter("");
                    }}
                  >
                    重置
                  </Button>
                )}
              </div>
            </div>

            {/* Batch Actions Bar */}
            {reports.length > 0 && (
              <div className="flex items-center gap-3 mb-3">
                <div className="flex items-center gap-2">
                  <Checkbox
                    checked={selectedIds.size === reports.length && reports.length > 0}
                    onCheckedChange={toggleSelectAll}
                    className="data-[state=checked]:bg-indigo-500 data-[state=checked]:border-indigo-500"
                  />
                  <span className="text-xs text-slate-500">
                    {selectedIds.size > 0
                      ? `已选 ${selectedIds.size} 项`
                      : "全选"}
                  </span>
                </div>
                {selectedIds.size > 0 && (
                  <Button
                    variant="outline"
                    size="sm"
                    className="h-8 px-3 text-xs text-red-600 border-red-200 hover:bg-red-50 hover:text-red-700"
                    onClick={handleDeleteBatch}
                    disabled={deleting}
                  >
                    {deleting ? (
                      <Loader2 className="w-3.5 h-3.5 mr-1 animate-spin" />
                    ) : (
                      <Trash2 className="w-3.5 h-3.5 mr-1" />
                    )}
                    批量删除 ({selectedIds.size})
                  </Button>
                )}
              </div>
            )}

            {loadingReports ? (
              <div className="text-center py-10 text-slate-400">
                <Loader2 className="w-6 h-6 animate-spin mx-auto mb-2" />
                <p className="text-sm">加载中...</p>
              </div>
            ) : reports.length === 0 ? (
              <div className="text-center py-10 text-slate-400">
                <Search className="w-8 h-8 mx-auto mb-2 opacity-50" />
                <p className="text-sm">暂无分析报告</p>
                <p className="text-xs mt-1">上传Excel文件并生成报告后将在此显示</p>
              </div>
            ) : (
              <div>
                {/* Table Header */}
                <div className="grid grid-cols-[40px_1fr_160px_100px_80px_40px] gap-2 px-3 py-2 text-xs font-semibold text-slate-500 bg-slate-50 rounded-t-lg border border-slate-200 border-b-0 items-center">
                  <span></span>
                  <span>报告名称</span>
                  <span>生成日期</span>
                  <span className="text-center">源文件</span>
                  <span className="text-center">状态</span>
                  <span></span>
                </div>
                {/* Table Body */}
                <div className="border border-slate-200 rounded-b-lg divide-y divide-slate-100">
                  {reports.map((report) => (
                    <div
                      key={report.id}
                      className={`grid grid-cols-[40px_1fr_160px_100px_80px_40px] gap-2 px-3 py-3 hover:bg-slate-50 transition-colors group items-center ${
                        selectedIds.has(report.id) ? "bg-indigo-50/50" : ""
                      }`}
                    >
                      <Checkbox
                        checked={selectedIds.has(report.id)}
                        onCheckedChange={() => toggleSelect(report.id)}
                        className="data-[state=checked]:bg-indigo-500 data-[state=checked]:border-indigo-500"
                        onClick={(e) => e.stopPropagation()}
                      />
                      <Link
                        href={`/report/${report.id}`}
                        className="text-sm font-medium text-slate-800 truncate group-hover:text-indigo-600 transition-colors"
                      >
                        {report.name}
                      </Link>
                      <span className="text-xs text-slate-500">
                        {formatDate(report.created_at)}
                      </span>
                      <span className="text-xs text-slate-400 truncate text-center" title={report.excel_name}>
                        {report.excel_name}
                      </span>
                      <div className="flex justify-center">
                        <Badge
                          variant={
                            report.status === "completed"
                              ? "default"
                              : report.status === "generating"
                              ? "secondary"
                              : "destructive"
                          }
                          className="text-xs"
                        >
                          {report.status === "completed"
                            ? "已完成"
                            : report.status === "generating"
                            ? "生成中"
                            : "失败"}
                        </Badge>
                      </div>
                      <button
                        onClick={() => handleDeleteSingle(report.id, report.name)}
                        className="opacity-0 group-hover:opacity-100 transition-opacity text-slate-400 hover:text-red-500 justify-self-center"
                        title="删除报告"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </CardContent>
        </Card>
      </main>

      {/* Progress Dialog */}
      <Dialog open={showProgress && !allDone} onOpenChange={() => {}}>
        <DialogContent className="sm:max-w-md" onPointerDownOutside={(e) => e.preventDefault()}>
          <DialogHeader>
            <DialogTitle>正在生成分析报告</DialogTitle>
            <DialogDescription className="sr-only">批量生成报告进度</DialogDescription>
          </DialogHeader>
          <div className="space-y-3 py-2">
            {generatingItems.map((item, idx) => (
              <div
                key={idx}
                className="flex items-center gap-3 text-sm p-2 rounded-lg bg-slate-50"
              >
                {item.status === "generating" ? (
                  <Loader2 className="w-4 h-4 text-indigo-500 animate-spin shrink-0" />
                ) : item.status === "done" ? (
                  <div className="w-4 h-4 rounded-full bg-green-500 flex items-center justify-center shrink-0">
                    <svg className="w-2.5 h-2.5 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={3}>
                      <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
                    </svg>
                  </div>
                ) : (
                  <div className="w-4 h-4 rounded-full bg-red-500 flex items-center justify-center shrink-0">
                    <X className="w-2.5 h-2.5 text-white" />
                  </div>
                )}
                <span className="text-slate-700 truncate flex-1">
                  {item.excelName}
                </span>
                <span
                  className={
                    item.status === "generating"
                      ? "text-indigo-500"
                      : item.status === "done"
                      ? "text-green-600"
                      : "text-red-500"
                  }
                >
                  {item.status === "generating"
                    ? "生成中..."
                    : item.status === "done"
                    ? "已完成"
                    : "失败"}
                </span>
              </div>
            ))}
          </div>
        </DialogContent>
      </Dialog>

      {/* Completed Dialog */}
      <Dialog
        open={showProgress && allDone}
        onOpenChange={(open) => {
          if (!open) setShowProgress(false);
        }}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>报告生成完成</DialogTitle>
            <DialogDescription className="sr-only">批量生成报告结果</DialogDescription>
          </DialogHeader>
          <div className="space-y-3 py-2">
            {generatingItems.map((item, idx) => (
              <div
                key={idx}
                className="flex items-center gap-3 text-sm p-2 rounded-lg bg-slate-50"
              >
                {item.status === "done" ? (
                  <div className="w-4 h-4 rounded-full bg-green-500 flex items-center justify-center shrink-0">
                    <svg className="w-2.5 h-2.5 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={3}>
                      <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
                    </svg>
                  </div>
                ) : (
                  <div className="w-4 h-4 rounded-full bg-red-500 flex items-center justify-center shrink-0">
                    <X className="w-2.5 h-2.5 text-white" />
                  </div>
                )}
                <span className="text-slate-700 truncate flex-1">
                  {item.excelName}
                </span>
                <span
                  className={
                    item.status === "done" ? "text-green-600" : "text-red-500"
                  }
                >
                  {item.status === "done" ? "已完成" : "失败"}
                </span>
              </div>
            ))}
          </div>
          <div className="flex justify-end gap-2 mt-2">
            <Button
              variant="outline"
              onClick={() => setShowProgress(false)}
              className="text-sm"
            >
              关闭
            </Button>
            <Button
              onClick={() => {
                setShowProgress(false);
                fetchReports();
              }}
              className="text-sm bg-indigo-500 hover:bg-indigo-600"
            >
              查看报告
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
