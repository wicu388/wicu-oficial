"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import ProductoEditor from "./ProductoEditor";
import ProductoNuevoForm from "./ProductoNuevoForm";

type Producto = {
  id: number;
  nombre: string | null;
  precio: string | number | null;
  categoria: string | null;
  activo: boolean | null;
  destacado: boolean | null;
  stock: number | null;
  stock_reservado?: number;
  stock_alerta?: number;
  imagen: string | null;
  imagenes?: string[] | string | null;
  descripcion: string | null;
  origen?: string | null;
  proveedor?: string | null;
};

type TipoMovimiento = "ajuste" | "reposicion" | "inicializacion";

const moneda = (valor: string | number | null) =>
  new Intl.NumberFormat("es-CO", {
    style: "currency",
    currency: "COP",
    maximumFractionDigits: 0,
  }).format(Number(valor) || 0);

function obtenerImagen(producto: Producto): string {
  if (Array.isArray(producto.imagenes)) {
    const primera = producto.imagenes.find(
      (imagen) => typeof imagen === "string" && imagen.trim()
    );
    if (primera) return primera;
  }

  if (typeof producto.imagenes === "string") {
    try {
      const lista = JSON.parse(producto.imagenes);
      if (Array.isArray(lista) && typeof lista[0] === "string") {
        return lista[0];
      }
    } catch {
      if (producto.imagenes.startsWith("http")) {
        return producto.imagenes;
      }
    }
  }

  return producto.imagen || "";
}

function calcularDisponible(producto: Producto): number | null {
  if (producto.stock === null || producto.stock === undefined) {
    return null;
  }

  return Math.max(
    0,
    Number(producto.stock) - Number(producto.stock_reservado ?? 0)
  );
}

function estadoInventario(producto: Producto) {
  const disponible = calcularDisponible(producto);

  if (disponible === null) {
    return {
      texto: "Sin definir",
      estilo: "bg-slate-500/15 text-slate-300",
    };
  }

  if (disponible === 0) {
    return {
      texto: "Agotado",
      estilo: "bg-red-500/15 text-red-300",
    };
  }

  const alerta = Number(producto.stock_alerta ?? 5);

  if (disponible <= alerta) {
    return {
      texto: "Stock bajo",
      estilo: "bg-yellow-500/15 text-yellow-300",
    };
  }

  return {
    texto: "Disponible",
    estilo: "bg-green-500/15 text-green-300",
  };
}

type MovimientoInventario = {
  id: string;
  producto_id: number;
  pedido_id: string | null;
  tipo: string;
  cantidad: number;
  stock_antes: number | null;
  stock_despues: number | null;
  reservado_antes: number | null;
  reservado_despues: number | null;
  nota: string | null;
  created_at: string;
};

function nombreOrigen(origen?: string | null) {
  switch (origen) {
    case "propio":
      return "Inventario WICU";
    case "dropshipping":
      return "Dropshipping";
    case "tercero":
      return "Vendedor tercero";
    default:
      return "Origen sin definir";
  }
}

export default function ProductosPanel() {
  const [productos, setProductos] = useState<Producto[]>([]);
  const [busqueda, setBusqueda] = useState("");
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState("");
  const [productoEditando, setProductoEditando] = useState<Producto | null>(null);
  const [creandoProducto, setCreandoProducto] = useState(false);

  const [productoInventario, setProductoInventario] =
    useState<Producto | null>(null);
  const [tipoMovimiento, setTipoMovimiento] =
    useState<TipoMovimiento>("reposicion");
  const [cantidadMovimiento, setCantidadMovimiento] = useState("");
  const [notaMovimiento, setNotaMovimiento] = useState("");
  const [guardandoMovimiento, setGuardandoMovimiento] = useState(false);
  const [mensajeInventario, setMensajeInventario] = useState("");
  const [errorInventario, setErrorInventario] = useState("");

  const [productoHistorial, setProductoHistorial] =
    useState<Producto | null>(null);
  const [movimientosHistorial, setMovimientosHistorial] =
    useState<MovimientoInventario[]>([]);
  const [cargandoHistorial, setCargandoHistorial] = useState(false);
  const [errorHistorial, setErrorHistorial] = useState("");

  async function abrirHistorial(producto: Producto) {
    setProductoHistorial(producto);
    setMovimientosHistorial([]);
    setCargandoHistorial(true);
    setErrorHistorial("");

    try {
      const respuesta = await fetch(
        `/api/admin/productos/inventario?producto_id=${producto.id}`,
        { cache: "no-store" }
      );
      const resultado = await respuesta.json();

      if (!respuesta.ok || !resultado.ok) {
        throw new Error(
          resultado.error || "No se pudo consultar el historial."
        );
      }

      setMovimientosHistorial(resultado.movimientos || []);
    } catch (err) {
      setErrorHistorial(
        err instanceof Error
          ? err.message
          : "Error al consultar el historial."
      );
    } finally {
      setCargandoHistorial(false);
    }
  }

  const cargarProductos = useCallback(async () => {
    const respuesta = await fetch("/api/admin/productos", {
      cache: "no-store",
    });
    const resultado = await respuesta.json();

    if (!respuesta.ok) {
      throw new Error(
        resultado.error || "No se pudieron cargar los productos."
      );
    }

    setProductos(resultado.productos || []);
  }, []);

  useEffect(() => {
    let activo = true;

    async function iniciar() {
      try {
        await cargarProductos();
      } catch (err) {
        if (activo) {
          setError(
            err instanceof Error
              ? err.message
              : "Error al consultar los productos."
          );
        }
      } finally {
        if (activo) setCargando(false);
      }
    }

    void iniciar();

    return () => {
      activo = false;
    };
  }, [cargarProductos]);

  const productosFiltrados = useMemo(() => {
    const termino = busqueda.trim().toLocaleLowerCase("es");

    if (!termino) return productos;

    return productos.filter((producto) =>
      [producto.nombre, producto.categoria, String(producto.id)]
        .filter(Boolean)
        .some((dato) =>
          String(dato).toLocaleLowerCase("es").includes(termino)
        )
    );
  }, [productos, busqueda]);

  async function guardarMovimiento(evento: React.FormEvent<HTMLFormElement>) {
    evento.preventDefault();

    if (!productoInventario) return;

    const cantidad = Number(cantidadMovimiento);

    if (!Number.isSafeInteger(cantidad) || cantidad <= 0) {
      setErrorInventario("La cantidad debe ser un entero mayor que cero.");
      return;
    }

    if (notaMovimiento.trim().length < 3) {
      setErrorInventario("Escribe una justificación de al menos 3 caracteres.");
      return;
    }

    setGuardandoMovimiento(true);
    setErrorInventario("");
    setMensajeInventario("");

    try {
      const respuesta = await fetch("/api/admin/productos/inventario", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          producto_id: productoInventario.id,
          tipo: tipoMovimiento,
          cantidad,
          nota: notaMovimiento.trim(),
        }),
      });

      const resultado = await respuesta.json();

      if (!respuesta.ok || !resultado.ok) {
        throw new Error(
          resultado.error || "No fue posible registrar el movimiento."
        );
      }

      await cargarProductos();

      setMensajeInventario(
        tipoMovimiento === "inicializacion"
          ? "Inventario inicializado correctamente."
          : tipoMovimiento === "reposicion"
            ? "Reposición registrada correctamente."
            : "Ajuste de inventario registrado correctamente."
      );

      setCantidadMovimiento("");
      setNotaMovimiento("");

      setProductoInventario(null);
    } catch (err) {
      setErrorInventario(
        err instanceof Error
          ? err.message
          : "Error al registrar el movimiento."
      );
    } finally {
      setGuardandoMovimiento(false);
    }
  }

  return (
    <section className="mt-8">
      <div className="mb-6 grid gap-3 sm:grid-cols-3">
        <div className="rounded-2xl border border-blue-400/20 bg-[#0d1729] p-5">
          <p className="text-sm text-slate-400">Productos registrados</p>
          <p className="mt-2 text-3xl font-black text-white">
            {productos.length}
          </p>
        </div>

        <div className="rounded-2xl border border-green-400/20 bg-[#0d1729] p-5">
          <p className="text-sm text-slate-400">Productos activos</p>
          <p className="mt-2 text-3xl font-black text-green-300">
            {productos.filter((producto) => producto.activo).length}
          </p>
        </div>

        <div className="rounded-2xl border border-yellow-400/20 bg-[#0d1729] p-5">
          <p className="text-sm text-slate-400">Productos inactivos</p>
          <p className="mt-2 text-3xl font-black text-yellow-300">
            {productos.filter((producto) => producto.activo === false).length}
          </p>
        </div>
      </div>

      <div className="mb-5 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-bold text-white">Inventario WICU</h2>
          <p className="mt-1 text-sm text-slate-400">
            Administra productos, existencias y reservas.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setCreandoProducto(true)}
          className="rounded-xl bg-cyan-500 px-5 py-3 font-bold text-slate-950 transition hover:bg-cyan-400"
        >
          + Crear producto
        </button>
      </div>

      <div className="mb-5">
        <label
          htmlFor="buscar-producto"
          className="mb-2 block text-sm font-semibold text-slate-300"
        >
          Buscar productos
        </label>
        <input
          id="buscar-producto"
          type="search"
          value={busqueda}
          onChange={(evento) => setBusqueda(evento.target.value)}
          placeholder="Nombre, categoría o código..."
          className="w-full rounded-xl border border-white/10 bg-[#0d1729] px-4 py-3 text-white outline-none transition placeholder:text-slate-500 focus:border-blue-400"
        />
      </div>

      {error && (
        <p className="mb-5 rounded-xl border border-red-400/30 bg-red-500/10 p-4 text-red-300">
          {error}
        </p>
      )}

      {mensajeInventario && (
        <p className="mb-5 rounded-xl border border-green-400/30 bg-green-500/10 p-4 text-green-300">
          {mensajeInventario}
        </p>
      )}

      {cargando ? (
        <p className="rounded-xl bg-[#0d1729] p-6 text-slate-300">
          Cargando productos...
        </p>
      ) : productosFiltrados.length === 0 ? (
        <p className="rounded-xl bg-[#0d1729] p-6 text-slate-300">
          No encontramos productos con esa búsqueda.
        </p>
      ) : (
        <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
          {productosFiltrados.map((producto) => {
            const imagen = obtenerImagen(producto);
            const disponible = calcularDisponible(producto);
            const estado = estadoInventario(producto);

            return (
              <article
                key={producto.id}
                className="overflow-hidden rounded-2xl border border-blue-400/20 bg-[#0d1729]"
              >
                <div className="flex h-52 items-center justify-center bg-slate-900 p-4">
                  {imagen ? (
                    <img
                      src={imagen}
                      alt={producto.nombre || "Producto WICU"}
                      className="h-full w-full object-contain"
                      loading="lazy"
                    />
                  ) : (
                    <span className="text-sm text-slate-500">
                      Imagen no disponible
                    </span>
                  )}
                </div>

                <div className="space-y-3 p-5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-semibold uppercase tracking-wider text-blue-300">
                      Código #{producto.id}
                    </span>
                    <span
                      className={`rounded-full px-3 py-1 text-xs font-bold ${
                        producto.activo
                          ? "bg-green-400/10 text-green-300"
                          : "bg-yellow-400/10 text-yellow-300"
                      }`}
                    >
                      {producto.activo ? "Activo" : "Inactivo"}
                    </span>
                  </div>

                  <h2 className="text-lg font-bold text-white">
                    {producto.nombre || "Producto sin nombre"}
                  </h2>

                  <p className="text-xl font-black text-blue-300">
                    {moneda(producto.precio)}
                  </p>

                  <div className="grid grid-cols-2 gap-3 border-t border-white/10 pt-3 text-sm">
                    <div>
                      <p className="text-slate-500">Categoría</p>
                      <p className="mt-1 text-slate-200">
                        {producto.categoria || "Sin categoría"}
                      </p>
                    </div>
                    <div>
                      <p className="text-slate-500">Origen</p>
                      <p className="mt-1 text-slate-200">
                        {nombreOrigen(producto.origen)}
                      </p>
                    </div>
                  </div>

                  <div className="space-y-3 rounded-xl border border-white/10 bg-slate-950/40 p-4">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-sm font-bold text-slate-200">
                        Control de existencias
                      </p>
                      <span
                        className={`rounded-full px-2.5 py-1 text-xs font-bold ${estado.estilo}`}
                      >
                        {estado.texto}
                      </span>
                    </div>

                    <div className="grid grid-cols-3 gap-2 text-center">
                      <div>
                        <p className="text-xs text-slate-500">Total</p>
                        <p className="mt-1 font-bold text-white">
                          {producto.stock ?? "—"}
                        </p>
                      </div>
                      <div>
                        <p className="text-xs text-slate-500">Reservado</p>
                        <p className="mt-1 font-bold text-yellow-300">
                          {producto.stock === null ||
                          producto.stock === undefined
                            ? "—"
                            : producto.stock_reservado ?? 0}
                        </p>
                      </div>
                      <div>
                        <p className="text-xs text-slate-500">Disponible</p>
                        <p className="mt-1 font-bold text-cyan-300">
                          {disponible ?? "—"}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center justify-between border-t border-white/10 pt-3 text-xs">
                      <span className="text-slate-400">
                        Alerta configurada
                      </span>
                      <span className="font-bold text-slate-200">
                        {producto.stock_alerta ?? 5} unidades
                      </span>
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        setProductoInventario(producto);
                        setTipoMovimiento(
                          disponible === null ? "inicializacion" : "reposicion"
                        );
                        setCantidadMovimiento("");
                        setNotaMovimiento("");
                        setErrorInventario("");
                        setMensajeInventario("");
                      }}
                      className="w-full rounded-lg border border-cyan-400/30 bg-cyan-500/10 px-3 py-2.5 text-sm font-bold text-cyan-200 transition hover:bg-cyan-500/20 disabled:cursor-not-allowed disabled:opacity-40"
                    >
                      {disponible === null
                        ? "Inicializar inventario"
                        : "Administrar inventario"}
                    </button>

                    <button
                      type="button"
                      onClick={() => void abrirHistorial(producto)}
                      className="w-full rounded-lg border border-blue-400/30 bg-blue-500/10 px-3 py-2.5 text-sm font-bold text-blue-200 transition hover:bg-blue-500/20"
                    >
                      Ver historial
                    </button>
                  </div>

                  <p className="border-t border-white/10 pt-3 text-xs text-slate-400">
                    {producto.destacado
                      ? "Producto destacado"
                      : "Sin destacar"}
                  </p>

                  <button
                    type="button"
                    onClick={() => setProductoEditando(producto)}
                    className="w-full rounded-xl border border-blue-400/30 bg-blue-500/10 px-4 py-3 font-bold text-blue-200 transition hover:bg-blue-500/20"
                  >
                    Editar producto
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {creandoProducto && (
        <ProductoNuevoForm
          onClose={() => setCreandoProducto(false)}
          onSaved={(nuevo) => {
            setProductos((actuales) => [nuevo, ...actuales]);
            setCreandoProducto(false);
            setBusqueda("");
          }}
        />
      )}

      {productoEditando && (
        <ProductoEditor
          producto={productoEditando}
          onClose={() => setProductoEditando(null)}
          onSaved={(actualizado) => {
            setProductos((actuales) =>
              actuales.map((producto) =>
                producto.id === productoEditando.id
                  ? { ...producto, ...actualizado }
                  : producto
              )
            );
            setProductoEditando(null);
          }}
        />
      )}

      {productoInventario && (
        <div className="fixed inset-0 z-[80] flex items-center justify-center overflow-y-auto bg-black/75 p-4">
          <div className="my-auto w-full max-w-lg rounded-2xl border border-cyan-400/20 bg-[#0d1729] p-6 shadow-2xl">
            <div className="mb-5 flex items-start justify-between gap-4">
              <div>
                <p className="text-xs font-bold uppercase tracking-wider text-cyan-300">
                  Inventario WICU · #{productoInventario.id}
                </p>
                <h3 className="mt-2 text-xl font-black text-white">
                  {productoInventario.nombre || "Producto"}
                </h3>
                <p className="mt-1 text-sm text-slate-400">
                  Disponible actualmente:{" "}
                  <strong className="text-cyan-200">
                    {calcularDisponible(productoInventario)}
                  </strong>
                </p>
              </div>

              <button
                type="button"
                onClick={() => setProductoInventario(null)}
                disabled={guardandoMovimiento}
                aria-label="Cerrar"
                className="rounded-lg px-3 py-2 text-slate-400 hover:bg-white/10 hover:text-white"
              >
                ✕
              </button>
            </div>

            <form onSubmit={guardarMovimiento} className="space-y-4">
              <div>
                <label className="mb-2 block text-sm font-semibold text-slate-300">
                  Tipo de movimiento
                </label>
                <select
                  value={tipoMovimiento}
                  onChange={(evento) =>
                    setTipoMovimiento(evento.target.value as TipoMovimiento)
                  }
                  disabled={guardandoMovimiento}
                  className="w-full rounded-xl border border-white/10 bg-slate-950 px-4 py-3 text-white outline-none focus:border-cyan-400"
                >
                  {productoInventario.stock == null ? (
                    <option value="inicializacion">Inicializar inventario</option>
                  ) : (
                    <>
                      <option value="reposicion">Reponer unidades</option>
                      <option value="ajuste">Descontar unidades</option>
                    </>
                  )}
                </select>
              </div>

              <div>
                <label
                  htmlFor="cantidad-movimiento"
                  className="mb-2 block text-sm font-semibold text-slate-300"
                >
                  Cantidad de unidades
                </label>
                <input
                  id="cantidad-movimiento"
                  type="number"
                  min="1"
                  step="1"
                  required
                  value={cantidadMovimiento}
                  onChange={(evento) =>
                    setCantidadMovimiento(evento.target.value)
                  }
                  disabled={guardandoMovimiento}
                  placeholder="Ej. 10"
                  className="w-full rounded-xl border border-white/10 bg-slate-950 px-4 py-3 text-white outline-none focus:border-cyan-400"
                />
              </div>

              <div>
                <label
                  htmlFor="nota-movimiento"
                  className="mb-2 block text-sm font-semibold text-slate-300"
                >
                  Justificación del movimiento
                </label>
                <textarea
                  id="nota-movimiento"
                  required
                  minLength={3}
                  maxLength={500}
                  rows={3}
                  value={notaMovimiento}
                  onChange={(evento) => setNotaMovimiento(evento.target.value)}
                  disabled={guardandoMovimiento}
                  placeholder="Explica el motivo del movimiento..."
                  className="w-full resize-y rounded-xl border border-white/10 bg-slate-950 px-4 py-3 text-white outline-none focus:border-cyan-400"
                />
              </div>

              {tipoMovimiento === "inicializacion" && (
                <p className="rounded-lg border border-emerald-400/20 bg-emerald-500/10 p-3 text-xs text-emerald-200">
                  Registra únicamente las unidades iniciales confirmadas por
                  WICU, el proveedor o el vendedor. Esta operación define el
                  inventario por primera vez y quedará registrada en el historial.
                </p>
              )}

              {tipoMovimiento === "ajuste" && (
                <p className="rounded-lg border border-yellow-400/20 bg-yellow-500/10 p-3 text-xs text-yellow-200">
                  Solo se podrán descontar unidades disponibles. Las unidades
                  reservadas estarán protegidas.
                </p>
              )}

              {tipoMovimiento === "reposicion" && (
                <p className="rounded-lg border border-cyan-400/20 bg-cyan-500/10 p-3 text-xs text-cyan-200">
                  La reposición aumentará las existencias y quedará registrada
                  en el historial de movimientos.
                </p>
              )}

              {errorInventario && (
                <p className="rounded-lg border border-red-400/30 bg-red-500/10 p-3 text-sm text-red-300">
                  {errorInventario}
                </p>
              )}

              <div className="flex flex-col-reverse gap-3 sm:flex-row">
                <button
                  type="button"
                  onClick={() => setProductoInventario(null)}
                  disabled={guardandoMovimiento}
                  className="flex-1 rounded-xl border border-white/10 px-4 py-3 font-bold text-slate-300 hover:bg-white/5 disabled:opacity-50"
                >
                  Cancelar
                </button>

                <button
                  type="submit"
                  disabled={guardandoMovimiento}
                  className="flex-1 rounded-xl bg-cyan-500 px-4 py-3 font-bold text-slate-950 transition hover:bg-cyan-400 disabled:opacity-50"
                >
                  {guardandoMovimiento
                    ? "Registrando..."
                    : "Registrar movimiento"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {productoHistorial && (
        <div className="fixed inset-0 z-[90] flex items-center justify-center overflow-y-auto bg-black/80 p-4">
          <div className="my-auto max-h-[90vh] w-full max-w-3xl overflow-y-auto rounded-2xl border border-blue-400/20 bg-[#0d1729] p-5 shadow-2xl sm:p-6">
            <div className="mb-5 flex items-start justify-between gap-4">
              <div>
                <p className="text-xs font-bold uppercase tracking-wider text-blue-300">
                  Historial de inventario · #{productoHistorial.id}
                </p>
                <h3 className="mt-2 text-xl font-black text-white">
                  {productoHistorial.nombre || "Producto"}
                </h3>
                <p className="mt-1 text-sm text-slate-400">
                  Últimos 50 movimientos registrados
                </p>
              </div>

              <button
                type="button"
                onClick={() => {
                  setProductoHistorial(null);
                  setMovimientosHistorial([]);
                  setErrorHistorial("");
                }}
                aria-label="Cerrar historial"
                className="rounded-lg px-3 py-2 text-slate-400 hover:bg-white/10 hover:text-white"
              >
                ✕
              </button>
            </div>

            {cargandoHistorial ? (
              <p className="rounded-xl bg-slate-950/60 p-6 text-center text-slate-300">
                Consultando movimientos...
              </p>
            ) : errorHistorial ? (
              <p className="rounded-xl border border-red-400/30 bg-red-500/10 p-4 text-sm text-red-300">
                {errorHistorial}
              </p>
            ) : movimientosHistorial.length === 0 ? (
              <p className="rounded-xl border border-white/10 bg-slate-950/40 p-6 text-center text-slate-300">
                Este producto todavía no tiene movimientos registrados.
              </p>
            ) : (
              <div className="space-y-3">
                {movimientosHistorial.map((movimiento) => {
                  const nombres: Record<string, string> = {
                    inicializacion: "Inicialización",
                    reposicion: "Reposición",
                    ajuste: "Ajuste o descuento",
                    reserva: "Reserva de pedido",
                    confirmacion: "Confirmación de pedido",
                    liberacion: "Liberación de reserva",
                  };

                  return (
                    <article
                      key={movimiento.id}
                      className="rounded-xl border border-white/10 bg-slate-950/40 p-4"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-bold text-blue-200">
                          {nombres[movimiento.tipo] || movimiento.tipo}
                        </span>
                        <span className="text-xs text-slate-400">
                          {new Date(movimiento.created_at).toLocaleString("es-CO")}
                        </span>
                      </div>

                      <p className="mt-3 text-sm text-slate-300">
                        Cantidad:{" "}
                        <strong className="text-white">
                          {movimiento.cantidad} unidades
                        </strong>
                      </p>

                      <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4">
                        <div className="rounded-lg bg-white/5 p-3">
                          <p className="text-xs text-slate-500">Stock anterior</p>
                          <p className="mt-1 font-bold text-white">
                            {movimiento.stock_antes ?? "—"}
                          </p>
                        </div>
                        <div className="rounded-lg bg-white/5 p-3">
                          <p className="text-xs text-slate-500">Stock posterior</p>
                          <p className="mt-1 font-bold text-cyan-200">
                            {movimiento.stock_despues ?? "—"}
                          </p>
                        </div>
                        <div className="rounded-lg bg-white/5 p-3">
                          <p className="text-xs text-slate-500">Reservado antes</p>
                          <p className="mt-1 font-bold text-yellow-200">
                            {movimiento.reservado_antes ?? "—"}
                          </p>
                        </div>
                        <div className="rounded-lg bg-white/5 p-3">
                          <p className="text-xs text-slate-500">Reservado después</p>
                          <p className="mt-1 font-bold text-yellow-200">
                            {movimiento.reservado_despues ?? "—"}
                          </p>
                        </div>
                      </div>

                      {movimiento.nota && (
                        <p className="mt-3 border-t border-white/10 pt-3 text-sm text-slate-400">
                          <strong className="text-slate-300">Justificación:</strong>{" "}
                          {movimiento.nota}
                        </p>
                      )}

                      {movimiento.pedido_id && (
                        <p className="mt-2 break-all text-xs text-slate-500">
                          Pedido asociado: {movimiento.pedido_id}
                        </p>
                      )}
                    </article>
                  );
                })}
              </div>
            )}

            <div className="mt-5 flex justify-end">
              <button
                type="button"
                onClick={() => {
                  setProductoHistorial(null);
                  setMovimientosHistorial([]);
                  setErrorHistorial("");
                }}
                className="rounded-xl border border-white/10 px-5 py-3 font-bold text-slate-300 transition hover:bg-white/5"
              >
                Cerrar historial
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
