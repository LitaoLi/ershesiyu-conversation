import { NextRequest, NextResponse } from "next/server";
import { getSupabaseClient } from "@/storage/database/supabase-client";
import { S3Storage } from "coze-coding-dev-sdk";

const storage = new S3Storage({
  endpointUrl: process.env.COZE_BUCKET_ENDPOINT_URL,
  accessKey: "",
  secretKey: "",
  bucketName: process.env.COZE_BUCKET_NAME,
  region: "cn-beijing",
});

export async function DELETE(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const client = getSupabaseClient();

    // First get the report to find the S3 key
    const { data, error: fetchError } = await client
      .from("reports")
      .select("id, report_key")
      .eq("id", id)
      .maybeSingle();

    if (fetchError) {
      throw new Error(`查询报告失败: ${fetchError.message}`);
    }

    if (!data) {
      return NextResponse.json({ error: "报告不存在" }, { status: 404 });
    }

    // Delete from S3
    try {
      await storage.deleteFile({ fileKey: data.report_key });
    } catch (s3Err) {
      // Log but don't block - S3 file might already be gone
      console.error("S3删除失败:", s3Err);
    }

    // Delete from database
    const { error: deleteError } = await client
      .from("reports")
      .delete()
      .eq("id", id);

    if (deleteError) {
      throw new Error(`删除报告失败: ${deleteError.message}`);
    }

    return NextResponse.json({ success: true });
  } catch (err) {
    const message = err instanceof Error ? err.message : "删除报告失败";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const client = getSupabaseClient();

    const { data, error } = await client
      .from("reports")
      .select("id, name, excel_name, status, created_at, report_key")
      .eq("id", id)
      .maybeSingle();

    if (error) {
      throw new Error(`查询报告失败: ${error.message}`);
    }

    if (!data) {
      return NextResponse.json({ error: "报告不存在" }, { status: 404 });
    }

    // If report has no content (still generating or failed)
    if (!data.report_key) {
      return NextResponse.json({
        id: data.id,
        name: data.name,
        excel_name: data.excel_name,
        status: data.status,
        created_at: data.created_at,
        report_html: data.status === "failed"
          ? "<div style='padding:40px;text-align:center;color:#dc2626;'><h2>报告生成失败</h2><p>该报告在生成过程中出现错误，请重新生成。</p></div>"
          : "<div style='padding:40px;text-align:center;color:#2563eb;'><h2>报告正在生成中</h2><p>请稍后再试。</p></div>",
      });
    }

    // Read the HTML report from S3
    const reportBuffer = await storage.readFile({ fileKey: data.report_key });
    const reportHtml = reportBuffer.toString("utf-8");

    return NextResponse.json({
      id: data.id,
      name: data.name,
      excel_name: data.excel_name,
      status: data.status,
      created_at: data.created_at,
      report_html: reportHtml,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "获取报告失败";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
