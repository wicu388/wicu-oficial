import { NextResponse } from "next/server";
import { createClient as createServerClient } from "@/lib/supabase/server";
import { createClient as createSupabaseClient } from "@supabase/supabase-js";

export const runtime = "nodejs";

export async function GET(request: Request) {
  try {
    const origin = request.headers.get("origin");

    if (origin) {
      let originHost = "";

      try {
        originHost = new URL(origin).host.toLowerCase();
      } catch {
        return NextResponse.json(
          { error: "Origen no autorizado." },
          { status: 403 }
        );
      }

      const hosts = [
        request.headers.get("host"),
        request.headers.get("x-forwarded-host"),
        new URL(request.url).host,
      ]
        .filter(Boolean)
        .flatMap((value) => value!.split(","))
        .map((value) => value.trim().toLowerCase());

      if (!hosts.includes(originHost)) {
        return NextResponse.json(
          { error: "Origen no autorizado." },
          { status: 403 }
        );
      }
    }

    const authClient = await createServerClient();
    const {
      data: { user },
      error: authError,
    } = await authClient.auth.getUser();

    if (
      authError ||
      !user ||
      user.id !== process.env.WICU_ADMIN_USER_ID
    ) {
      return NextResponse.json(
        { error: "No autorizado." },
        { status: 401 }
      );
    }

    const { searchParams } = new URL(request.url);
    const productoId = Number(searchParams.get("producto_id"));

    if (!Number.isSafeInteger(productoId) || productoId <= 0) {
      return NextResponse.json(
        { error: "Código de producto inválido." },
        { status: 400 }
      );
    }

    const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const secret = process.env.SUPABASE_SECRET_KEY;

    if (!url || !secret) {
      return NextResponse.json(
        { error: "Configuración del servidor incompleta." },
        { status: 500 }
      );
    }

    const supabase = createSupabaseClient(url, secret, {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
        detectSessionInUrl: false,
      },
    });

    const { data, error } = await supabase
      .from("movimientos_inventario")
      .select(
        "id, producto_id, pedido_id, tipo, cantidad, stock_antes, stock_despues, reservado_antes, reservado_despues, nota, created_at"
      )
      .eq("producto_id", productoId)
      .order("created_at", { ascending: false })
      .limit(50);

    if (error) {
      console.error("Error al consultar historial:", error.message);
      return NextResponse.json(
        { error: "No fue posible consultar el historial de inventario." },
        { status: 500 }
      );
    }

    return NextResponse.json({
      ok: true,
      movimientos: data || [],
    });
  } catch {
    return NextResponse.json(
      { error: "Error interno al consultar el historial." },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  try {
    const origin = request.headers.get("origin");

    if (origin) {
      let originHost = "";

      try {
        originHost = new URL(origin).host.toLowerCase();
      } catch {
        return NextResponse.json(
          { error: "Origen no autorizado." },
          { status: 403 }
        );
      }

      const hosts = [
        request.headers.get("host"),
        request.headers.get("x-forwarded-host"),
        new URL(request.url).host,
      ]
        .filter(Boolean)
        .flatMap((value) => value!.split(","))
        .map((value) => value.trim().toLowerCase());

      if (!hosts.includes(originHost)) {
        return NextResponse.json(
          { error: "Origen no autorizado." },
          { status: 403 }
        );
      }
    }

    const authClient = await createServerClient();
    const {
      data: { user },
      error: authError,
    } = await authClient.auth.getUser();

    if (
      authError ||
      !user ||
      user.id !== process.env.WICU_ADMIN_USER_ID
    ) {
      return NextResponse.json(
        { error: "No autorizado." },
        { status: 401 }
      );
    }

    const body = await request.json();
    const { producto_id, tipo, cantidad, nota } = body;

    if (!Number.isInteger(producto_id) || producto_id <= 0) {
      return NextResponse.json(
        { error: "Código de producto inválido." },
        { status: 400 }
      );
    }

    if (!["inicializacion", "ajuste", "reposicion"].includes(tipo)) {
      return NextResponse.json(
        { error: "Tipo de movimiento no válido." },
        { status: 400 }
      );
    }

    if (!Number.isInteger(cantidad) || cantidad <= 0) {
      return NextResponse.json(
        { error: "La cantidad debe ser un entero mayor que cero." },
        { status: 400 }
      );
    }

    if (
      typeof nota !== "string" ||
      nota.trim().length < 3 ||
      nota.trim().length > 500
    ) {
      return NextResponse.json(
        { error: "La nota debe tener entre 3 y 500 caracteres." },
        { status: 400 }
      );
    }

    const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const secret = process.env.SUPABASE_SECRET_KEY;

    if (!url || !secret) {
      return NextResponse.json(
        { error: "Configuración del servidor incompleta." },
        { status: 500 }
      );
    }

    const supabase = createSupabaseClient(url, secret, {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
        detectSessionInUrl: false,
      },
    });

    const { data, error } =
      tipo === "inicializacion"
        ? await supabase.rpc("inicializar_stock_producto", {
            p_producto_id: producto_id,
            p_cantidad: cantidad,
            p_nota: nota.trim(),
          })
        : await supabase.rpc("ajustar_stock_producto", {
            p_producto_id: producto_id,
            p_tipo: tipo,
            p_cantidad: cantidad,
            p_nota: nota.trim(),
          });

    if (error) {
      console.error("Error al registrar movimiento:", error.message);

      const mensaje = error.message || "";

      if (
        mensaje.includes("no encontrado") ||
        mensaje.includes("no definido")
      ) {
        return NextResponse.json(
          { error: "El producto no tiene inventario definido o no existe." },
          { status: 409 }
        );
      }

      if (
        mensaje.includes("reserv") ||
        mensaje.includes("supera")
      ) {
        return NextResponse.json(
          { error: "El retiro supera las unidades disponibles para retirar." },
          { status: 409 }
        );
      }

      return NextResponse.json(
        { error: "No fue posible registrar el movimiento de inventario." },
        { status: 409 }
      );
    }

    return NextResponse.json({ ok: true, movimiento: data });
  } catch {
    return NextResponse.json(
      { error: "Solicitud inválida o error interno." },
      { status: 400 }
    );
  }
}
