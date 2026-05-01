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

export async function POST(request: NextRequest) {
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
