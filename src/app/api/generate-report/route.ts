import { NextRequest, NextResponse } from "next/server";
import { getSupabaseClient } from "@/storage/database/supabase-client";
import { S3Storage, LLMClient, Config, HeaderUtils } from "coze-coding-dev-sdk";
import * as XLSX from "xlsx";

// Kimi API 配置（仅后端使用，不暴露给前端）
const KIMI_API_KEY = process.env.KIMI_API_KEY || "sk-46MHWgW5ZmkOTpkQ8oI2BSqOUhJk759EwVLzz2AP4jPqkAiP";
const KIMI_API_URL = "https://api.moonshot.cn/v1/chat/completions";
const KIMI_MODEL = "kimi-k2.6";

const storage = new S3Storage({
  endpointUrl: process.env.COZE_BUCKET_ENDPOINT_URL,
  accessKey: "",
  secretKey: "",
  bucketName: process.env.COZE_BUCKET_NAME,
  region: "cn-beijing",
});

// 最大允许发送给 LLM 的字符数（约 5 万字符 ≈ 1.5 万中文 token）
const MAX_EXCEL_TEXT_LENGTH = 50000;

function excelToText(buffer: Buffer, fileName: string): string {
  const workbook = XLSX.read(buffer, { type: "buffer" });
  const parts: string[] = [];
  let totalLength = 0;

  for (const sheetName of workbook.SheetNames) {
    const sheet = workbook.Sheets[sheetName];
    const jsonData = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, {
      defval: "",
    });

    if (jsonData.length === 0) continue;

    const sheetHeader = `--- 工作表: ${sheetName} ---`;
    const headers = Object.keys(jsonData[0]);
    const headerLine = `列名: ${headers.join(", ")}`;

    parts.push(sheetHeader);
    parts.push(headerLine);
    totalLength += sheetHeader.length + headerLine.length + 2;

    for (let i = 0; i < jsonData.length; i++) {
      const rowStr = headers
        .map((h) => `${h}: ${jsonData[i][h] ?? ""}`)
        .join(" | ");

      if (totalLength + rowStr.length + 1 > MAX_EXCEL_TEXT_LENGTH) {
        const remaining = jsonData.length - i;
        parts.push(
          `\n[数据已截断] 共 ${jsonData.length} 行，已展示前 ${i} 行，剩余 ${remaining} 行未展示。请在分析时注意数据不完整的情况。`
        );
        break;
      }

      parts.push(rowStr);
      totalLength += rowStr.length + 1;
    }

    if (totalLength >= MAX_EXCEL_TEXT_LENGTH) break;
  }

  return parts.join("\n");
}

function generateReportName(excelName: string): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  const h = String(now.getHours()).padStart(2, "0");
  const datePrefix = `${y}${m}${d}${h}`;
  const baseName = excelName.replace(/\.(xlsx|xls|csv)$/i, "");
  return `${datePrefix}_${baseName}`;
}

interface ChatMessage {
  role: "system" | "user" | "assistant";
  content: string;
}

/**
 * 调用 Kimi API 生成回复（流式调用，避免超时）
 */
async function callKimiAPI(messages: ChatMessage[]): Promise<string> {
  const requestBody = {
    model: KIMI_MODEL,
    messages,
    stream: true,
    // 不传 temperature，使用 Kimi API 默认值
  };

  console.log("[Kimi API] 发送流式请求:", JSON.stringify({
    model: requestBody.model,
    messageCount: messages.length,
    stream: requestBody.stream,
  }));

  const response = await fetch(KIMI_API_URL, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${KIMI_API_KEY}`,
    },
    body: JSON.stringify(requestBody),
    signal: AbortSignal.timeout(600000), // 10分钟总超时
  });

  console.log("[Kimi API] 响应状态:", response.status, response.statusText);

  if (!response.ok) {
    let errorDetail = "";
    let rawResponse = "";
    try {
      rawResponse = await response.text();
      const errorData = JSON.parse(rawResponse);
      const errorMsg =
        errorData?.error?.message ||
        errorData?.message ||
        errorData?.error?.type ||
        JSON.stringify(errorData);
      errorDetail = `${response.status}: ${errorMsg}\n\n[请求详情] model=${requestBody.model}, stream=${requestBody.stream}\n[原始响应] ${rawResponse.substring(0, 500)}`;
    } catch {
      errorDetail = `${response.status}: ${rawResponse}\n\n[请求详情] model=${requestBody.model}, stream=${requestBody.stream}`;
    }
    throw new Error(errorDetail);
  }

  // 解析 SSE 流式响应
  const reader = response.body?.getReader();
  if (!reader) {
    throw new Error("Kimi API 响应体为空，无法读取流");
  }

  const decoder = new TextDecoder();
  let fullContent = "";
  let buffer = "";

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;

    buffer += decoder.decode(value, { stream: true });
    const lines = buffer.split("\n");
    buffer = lines.pop() || "";

    for (const line of lines) {
      const trimmed = line.trim();
      if (!trimmed || !trimmed.startsWith("data: ")) continue;
      const data = trimmed.slice(6);
      if (data === "[DONE]") continue;

      try {
        const parsed = JSON.parse(data);
        const delta = parsed?.choices?.[0]?.delta?.content;
        if (delta) {
          fullContent += delta;
          if (fullContent.length % 5000 < delta.length) {
            console.log(`[Kimi API] 流式进度: 已接收${fullContent.length}字符`);
          }
        }
      } catch {
        // 忽略无法解析的行
      }
    }
  }

  if (!fullContent) {
    throw new Error("Kimi API 流式响应内容为空");
  }

  console.log("[Kimi API] 流式响应完成，总长度:", fullContent.length);
  return fullContent;
}

/**
 * 根据模型选择调用对应的 LLM 服务
 */
async function callLLM(
  model: string,
  messages: ChatMessage[],
  temperature: number,
): Promise<string> {
  // Kimi 模型使用独立 API
  if (model === KIMI_MODEL) {
    return callKimiAPI(messages);
  }

  // 其他模型使用 coze-coding-dev-sdk
  const config = new Config();
  const llmClient = new LLMClient(config);

  const response = await llmClient.invoke(messages, {
    model,
    temperature,
  });

  return response.content;
}

/**
 * 后台生成报告的核心逻辑
 * 不依赖 request 对象，可以在异步任务中独立运行
 */
async function generateReportInBackground(
  reportId: string,
  reportName: string,
  excelBuffer: Buffer,
  excelFileName: string,
  prompt: string,
  model: string
) {
  const client = getSupabaseClient();

  try {
    // 1. 解析 Excel
    const excelText = excelToText(excelBuffer, excelFileName);
    console.log(`[bg-report] Excel解析完成: ${excelFileName}, 数据长度=${excelText.length}字符`);

    if (!excelText.trim()) {
      await client.from("reports").update({ status: "failed" }).eq("id", reportId);
      console.error(`[bg-report] Excel内容为空: ${excelFileName}`);
      return;
    }

    // 2. 调用 LLM
    const systemPrompt = `你是一位专业的二奢(二手奢侈品)行业C2P私域顾问聊天记录分析专家。你需要根据用户提供的聊天记录数据和用户的分析要求，生成一份专业的HTML格式分析报告。

要求：
1. 报告必须使用完整的HTML格式，包含内联CSS样式，确保美观大方
2. 报告结构应包含：标题、概述、详细分析、结论与建议等部分
3. 使用表格、列表等HTML元素使报告清晰易读
4. 配色方案使用专业商务风格，主色调使用深蓝(#1e3a5f)和浅灰
5. 数据引用要准确，分析要有洞察力
6. 报告必须是纯HTML，不要包含<!DOCTYPE>、<html>、<head>、<body>等外层标签，只需要从<div>开始的内容`;

    const truncated = excelText.includes("[数据已截断]");
    const userMessage = `以下是从Excel文件"${excelFileName}"中提取的聊天记录数据${truncated ? "（因数据量过大已截断，请基于已有数据进行分析并在报告中注明数据截断情况）" : ""}：

${excelText}

---

我的分析要求：
${prompt}

请根据以上聊天记录数据和分析要求，生成一份详细的HTML格式分析报告。`;

    const messages: ChatMessage[] = [
      { role: "system", content: systemPrompt },
      { role: "user", content: userMessage },
    ];

    console.log(`[bg-report] 开始调用LLM: reportId=${reportId}, model=${model}`);
    const reportHtml = await callLLM(model, messages, 0.3);
    console.log(`[bg-report] LLM调用完成: reportId=${reportId}, 报告长度=${reportHtml.length}字符`);

    // 3. 上传到 S3
    const reportKey = await storage.uploadFile({
      fileContent: Buffer.from(reportHtml, "utf-8"),
      fileName: `reports/${reportName}.html`,
      contentType: "text/html; charset=utf-8",
    });

    // 4. 更新数据库状态为 completed
    const { error: updateError } = await client
      .from("reports")
      .update({
        report_key: reportKey,
        status: "completed",
      })
      .eq("id", reportId);

    if (updateError) {
      console.error(`[bg-report] 更新报告状态失败: ${updateError.message}`);
    } else {
      console.log(`[bg-report] 报告生成完成: ${reportName}`);
    }
  } catch (error) {
    // 更新状态为 failed
    await client.from("reports").update({ status: "failed" }).eq("id", reportId);

    const message = error instanceof Error ? error.message : "生成报告失败";
    const stack = error instanceof Error ? error.stack : "";
    console.error(`[bg-report] 报告生成失败: ${reportName}, 错误: ${message}`, stack);
  }
}

/**
 * POST /api/generate-report
 * 异步架构：立即返回 report_id，后台静默生成报告
 */
export async function POST(request: NextRequest) {
  try {
    const formData = await request.formData();
    const file = formData.get("file") as File | null;
    const prompt = formData.get("prompt") as string | null;
    const model = (formData.get("model") as string | null) || "doubao-seed-2-0-pro-260215";

    if (!file) {
      return NextResponse.json({ error: "请上传Excel文件" }, { status: 400 });
    }
    if (!prompt?.trim()) {
      return NextResponse.json({ error: "请输入分析提示词" }, { status: 400 });
    }

    // Read file buffer
    const arrayBuffer = await file.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);

    // Generate report name
    const reportName = generateReportName(file.name);

    // Insert a generating report record into DB
    const client = getSupabaseClient();
    const { data: reportData, error: insertError } = await client
      .from("reports")
      .insert({
        name: reportName,
        excel_name: file.name,
        prompt: prompt.trim(),
        report_key: "pending",
        status: "generating",
      })
      .select("id")
      .single();

    if (insertError) {
      throw new Error(`创建报告记录失败: ${insertError.message}`);
    }

    const reportId = reportData.id;

    // 立即返回 report_id，后台异步生成报告
    // 使用 Promise 启动后台任务，不 await
    generateReportInBackground(
      reportId,
      reportName,
      buffer,
      file.name,
      prompt.trim(),
      model
    ).catch((err) => {
      console.error("[generate-report] 后台任务异常:", err);
    });

    // 立即返回，前端无需等待 LLM 完成
    return NextResponse.json({
      success: true,
      report_id: reportId,
      report_name: reportName,
      status: "generating",
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "处理请求失败";
    console.error("[generate-report] 请求处理失败:", message);
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
