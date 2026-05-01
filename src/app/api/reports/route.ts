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

export async function DELETE(request: NextRequest) {
  try {
    let ids: string[];
    try {
      const body = await request.json();
      ids = body.ids;
    } catch (parseErr) {
      const msg = parseErr instanceof Error ? parseErr.message : "请求体解析失败";
      return NextResponse.json(
        { error: `请求体解析失败: ${msg}，请确保请求体为JSON格式` },
        { status: 400 }
      );
    }

    if (!ids || !Array.isArray(ids) || ids.length === 0) {
      return NextResponse.json(
        { error: "请提供要删除的报告ID列表" },
        { status: 400 }
      );
    }

    const client = getSupabaseClient();

    // Fetch report keys for S3 cleanup
    const { data: reportsToDelete, error: fetchError } = await client
      .from("reports")
      .select("id, report_key")
      .in("id", ids);

    if (fetchError) {
      throw new Error(`查询待删除报告失败: ${fetchError.message}`);
    }

    // Delete S3 files
    if (reportsToDelete) {
      for (const report of reportsToDelete) {
        try {
          await storage.deleteFile({ fileKey: report.report_key });
        } catch (s3Err) {
          console.error("S3删除失败:", s3Err);
        }
      }
    }

    // Delete from database
    const { error: deleteError } = await client
      .from("reports")
      .delete()
      .in("id", ids);

    if (deleteError) {
      throw new Error(`批量删除报告失败: ${deleteError.message}`);
    }

    return NextResponse.json({
      success: true,
      deletedCount: ids.length,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "批量删除报告失败";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function GET(request: NextRequest) {
  try {
    const client = getSupabaseClient();
    const { searchParams } = new URL(request.url);
    const dateFilter = searchParams.get("date");
    const nameFilter = searchParams.get("name");

    let query = client
      .from("reports")
      .select("id, name, excel_name, status, created_at")
      .order("created_at", { ascending: false })
      .limit(100);

    if (dateFilter) {
      const start = `${dateFilter}T00:00:00+00:00`;
      const end = `${dateFilter}T23:59:59+00:00`;
      query = query.gte("created_at", start).lte("created_at", end);
    }

    if (nameFilter) {
      query = query.ilike("name", `%${nameFilter}%`);
    }

    const { data, error } = await query;

    if (error) {
      throw new Error(`查询报告列表失败: ${error.message}`);
    }

    return NextResponse.json({ reports: data || [] });
  } catch (err) {
    const message = err instanceof Error ? err.message : "查询报告列表失败";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
