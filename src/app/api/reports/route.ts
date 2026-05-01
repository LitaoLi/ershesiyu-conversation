import { NextRequest, NextResponse } from "next/server";
import { getSupabaseClient } from "@/storage/database/supabase-client";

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
