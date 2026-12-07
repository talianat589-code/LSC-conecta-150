
import { useState, type ChangeEvent } from "react";

import {
  CLAVE_MANIFIESTO_LSC50,
  validarRegistroManifiestoLSC50,
} from "../data/lsc50Manifest";

const CLAVES_RESPALDO = [
  "lsc-conecta-muestras",
  "lsc-conecta-secuencias-v1",
  "lsc-conecta-motion-dataset-v1",
  "lsc-conecta-trayectorias",
  "lsc-conecta-revisiones-linguisticas-v1",
  "lsc-conecta-registros-fuentes-v1",
] as const;

type ClaveRespaldo = (typeof CLAVES_RESPALDO)[number];

type DatosRespaldo = Record<ClaveRespaldo, string | null> & {
  [CLAVE_MANIFIESTO_LSC50]?: string | null;
};

type ResumenRespaldo = {
  muestras: number;
  trayectorias: number;
  revisiones: number;
  expedientes: number;
  secuencias: number;
  registrosLSC50: number;
};

function esObjeto(
  valor: unknown
): valor is Record<string, unknown> {
  return (
    typeof valor === "object" &&
    valor !== null &&
    !Array.isArray(valor)
  );
}

function esSecuenciaRespaldoValida(
  valor: unknown
): boolean {
  if (!esObjeto(valor)) return false;

  if (
    typeof valor.id !== "string" ||
    !valor.id.trim() ||
    !Array.isArray(valor.pasos) ||
    valor.pasos.length < 2 ||
    valor.pasos.length > 8 ||
    !valor.pasos.every(
      (paso) =>
        typeof paso === "string" &&
        paso.trim().length > 0
    ) ||
    typeof valor.inicio !== "string" ||
    typeof valor.fin !== "string" ||
    valor.estado !== "experimental"
  ) {
    return false;
  }

  const inicio = Date.parse(valor.inicio);
  const fin = Date.parse(valor.fin);

  if (
    !Number.isFinite(inicio) ||
    !Number.isFinite(fin) ||
    fin < inicio
  ) {
    return false;
  }

  // Compatibilidad con secuencias antiguas.
  if (
    valor.idSesion !== undefined &&
    (
      typeof valor.idSesion !== "string" ||
      !valor.idSesion.trim()
    )
  ) {
    return false;
  }

  // Validación de las marcas de tiempo nuevas.
  if (valor.momentos !== undefined) {
    if (
      !Array.isArray(valor.momentos) ||
      valor.momentos.length !== valor.pasos.length ||
      !valor.momentos.every(
        (momento) =>
          typeof momento === "number" &&
          Number.isFinite(momento) &&
          momento >= 0 &&
          momento <= 8640000000000000
      )
    ) {
      return false;
    }

    for (
      let indice = 1;
      indice < valor.momentos.length;
      indice++
    ) {
      if (
        valor.momentos[indice] <
        valor.momentos[indice - 1]
      ) {
        return false;
      }
    }

    if (
      valor.momentos[0] !== inicio ||
      valor.momentos[valor.momentos.length - 1] !== fin
    ) {
      return false;
    }
  }

  return true;
}

function validarDatosRespaldo(
  contenido: unknown
):
  | { valido: true; datos: DatosRespaldo }
  | { valido: false; mensaje: string } {
  if (!esObjeto(contenido)) {
    return {
      valido: false,
      mensaje: "El archivo no contiene un objeto JSON válido.",
    };
  }

  if (
    contenido.proyecto !== "LSC Conecta" ||
    contenido.versionFormato !== 1
  ) {
    return {
      valido: false,
      mensaje:
        "El archivo no corresponde a un respaldo compatible de LSC Conecta.",
    };
  }

  if (!esObjeto(contenido.datos)) {
    return {
      valido: false,
      mensaje: "No se encontró la sección de datos del respaldo.",
    };
  }

  const datos = contenido.datos;

  for (const clave of CLAVES_RESPALDO) {
    if (!Object.prototype.hasOwnProperty.call(datos, clave)) {
      return {
        valido: false,
        mensaje: `Falta la sección de datos: ${clave}.`,
      };
    }

    const valor = datos[clave];

    if (valor !== null && typeof valor !== "string") {
      return {
        valido: false,
        mensaje: `El contenido de ${clave} tiene un formato incorrecto.`,
      };
    }

    if (typeof valor === "string") {
      try {
        const parseado: unknown = JSON.parse(valor);

        if (
          clave === "lsc-conecta-muestras" ||
          clave === "lsc-conecta-motion-dataset-v1" ||
          clave === "lsc-conecta-trayectorias"
        ) {
          if (!Array.isArray(parseado)) {
            return {
              valido: false,
              mensaje: `La sección ${clave} no contiene una lista válida.`,
            };
          }
        } else if (clave === "lsc-conecta-secuencias-v1") {
          if (
            !Array.isArray(parseado) ||
            !parseado.every(esSecuenciaRespaldoValida)
          ) {
            return {
              valido: false,
              mensaje:
                "El historial contiene secuencias incompletas o incorrectas.",
            };
          }
        } else if (!esObjeto(parseado)) {
          return {
            valido: false,
            mensaje: `La sección ${clave} no contiene registros válidos.`,
          };
        }
      } catch {
        return {
          valido: false,
          mensaje: `No se pudo interpretar la sección ${clave}.`,
        };
      }
    }
  }

  if (
    Object.prototype.hasOwnProperty.call(
      datos,
      CLAVE_MANIFIESTO_LSC50
    )
  ) {
    const manifiesto = datos[CLAVE_MANIFIESTO_LSC50];

    if (
      manifiesto !== null &&
      typeof manifiesto !== "string"
    ) {
      return {
        valido: false,
        mensaje: "El manifiesto LSC50 tiene un formato incorrecto.",
      };
    }

    if (typeof manifiesto === "string") {
      try {
        const registros: unknown = JSON.parse(manifiesto);

        if (
          !Array.isArray(registros) ||
          !registros.every(validarRegistroManifiestoLSC50)
        ) {
          return {
            valido: false,
            mensaje: "Los registros del manifiesto LSC50 no son válidos.",
          };
        }
      } catch {
        return {
          valido: false,
          mensaje: "No se pudo interpretar el manifiesto LSC50.",
        };
      }
    }
  }

  return {
    valido: true,
    datos: datos as DatosRespaldo,
  };
}

function resumirDatos(
  datos: DatosRespaldo
): ResumenRespaldo {
  function leer(clave: ClaveRespaldo): unknown {
    const contenido = datos[clave];

    if (!contenido) return null;

    try {
      return JSON.parse(contenido);
    } catch {
      return null;
    }
  }

  const muestras = leer("lsc-conecta-muestras");
  const secuencias = leer(
    "lsc-conecta-secuencias-v1"
  );
  const trayectorias = leer(
    "lsc-conecta-motion-dataset-v1"
  );
  const trayectoriasAntiguas = leer(
    "lsc-conecta-trayectorias"
  );
  const revisiones = leer(
    "lsc-conecta-revisiones-linguisticas-v1"
  );
  const expedientes = leer(
    "lsc-conecta-registros-fuentes-v1"
  );

  const contenidoManifiesto =
  datos[CLAVE_MANIFIESTO_LSC50];

let registrosLSC50 = 0;

if (contenidoManifiesto) {
  try {
    const registros: unknown = JSON.parse(
      contenidoManifiesto
    );

    if (Array.isArray(registros)) {
      registrosLSC50 = registros.length;
    }
  } catch {
    registrosLSC50 = 0;
  }
}

return {
  muestras: Array.isArray(muestras)
    ? muestras.length
    : 0,

  trayectorias:
    (Array.isArray(trayectorias)
      ? trayectorias.length
      : 0) +
    (Array.isArray(trayectoriasAntiguas)
      ? trayectoriasAntiguas.length
      : 0),

  revisiones: esObjeto(revisiones)
    ? Object.keys(revisiones).length
    : 0,

  expedientes: esObjeto(expedientes)
    ? Object.keys(expedientes).length
    : 0,

  secuencias: Array.isArray(secuencias)
    ? secuencias.length
    : 0,

  registrosLSC50,
};
}

export default function LSCDataBackup() {
  const [mensaje, setMensaje] = useState("");
  const [respaldoPendiente, setRespaldoPendiente] =
    useState<DatosRespaldo | null>(null);

  const [nombreArchivo, setNombreArchivo] = useState("");
  const [resumen, setResumen] =
    useState<ResumenRespaldo | null>(null);

  const [procesando, setProcesando] = useState(false);

  function crearRespaldo(): DatosRespaldo {
    const datos = {} as DatosRespaldo;

    for (const clave of CLAVES_RESPALDO) {
      datos[clave] = localStorage.getItem(clave);
    }

    datos[CLAVE_MANIFIESTO_LSC50] =
      localStorage.getItem(CLAVE_MANIFIESTO_LSC50);

    return datos;
  }

  function descargarRespaldo() {
    try {
      const datos = crearRespaldo();

      const archivo = {
        proyecto: "LSC Conecta",
        versionFormato: 1,
        fechaExportacion: new Date().toISOString(),
        datos,
      };

      const contenido = JSON.stringify(
        archivo,
        null,
        2
      );

      const blob = new Blob(
        [contenido],
        { type: "application/json" }
      );

      const url = URL.createObjectURL(blob);
      const enlace = document.createElement("a");

      enlace.href = url;
      enlace.download =
        `LSC-Conecta-respaldo-${new Date()
          .toISOString()
          .slice(0, 10)}.json`;

      document.body.appendChild(enlace);
      enlace.click();
      enlace.remove();

      URL.revokeObjectURL(url);

      setMensaje(
        "Respaldo descargado correctamente."
      );
    } catch (error) {
      console.error(
        "Error al crear el respaldo:",
        error
      );

      setMensaje(
        "No se pudo crear el respaldo. Comprueba el almacenamiento del navegador."
      );
    }
  }

  async function seleccionarArchivo(
    evento: ChangeEvent<HTMLInputElement>
  ) {
    const archivo = evento.target.files?.[0];

    setRespaldoPendiente(null);
    setResumen(null);
    setNombreArchivo("");
    setMensaje("");

    if (!archivo) return;

    if (archivo.size > 25 * 1024 * 1024) {
      setMensaje(
        "El archivo supera el límite de 25 MB."
      );
      evento.target.value = "";
      return;
    }

    setProcesando(true);

    try {
      const texto = await archivo.text();
      const contenido: unknown = JSON.parse(texto);

      const resultado =
        validarDatosRespaldo(contenido);

      if (!resultado.valido) {
        setMensaje(resultado.mensaje);
        return;
      }

      setRespaldoPendiente(resultado.datos);
      setNombreArchivo(archivo.name);
      setResumen(resumirDatos(resultado.datos));

      setMensaje(
        "Respaldo verificado. Puedes revisar su contenido antes de restaurarlo."
      );
    } catch {
      setMensaje(
        "No se pudo leer el archivo. Comprueba que sea un respaldo JSON válido."
      );
    } finally {
      setProcesando(false);
      evento.target.value = "";
    }
  }

  function restaurarRespaldo() {
    if (!respaldoPendiente) return;

    const confirmar = window.confirm(
      "La restauración reemplazará los datos locales de LSC Conecta incluidos en este respaldo. Descarga primero una copia de seguridad de los datos actuales. ¿Deseas continuar?"
    );

    if (!confirmar) return;

    const anteriores = crearRespaldo();

    try {
      for (const clave of CLAVES_RESPALDO) {
        const valor = respaldoPendiente[clave];

        if (valor === null) {
          localStorage.removeItem(clave);
        } else {
          localStorage.setItem(clave, valor);
        }
      }

      if (
        Object.prototype.hasOwnProperty.call(
          respaldoPendiente,
          CLAVE_MANIFIESTO_LSC50
        )
      ) {
        const manifiesto =
          respaldoPendiente[CLAVE_MANIFIESTO_LSC50];

        if (manifiesto === null) {
          localStorage.removeItem(
            CLAVE_MANIFIESTO_LSC50
          );
        } else if (typeof manifiesto === "string") {
          localStorage.setItem(
            CLAVE_MANIFIESTO_LSC50,
            manifiesto
          );
        }
      }

      setMensaje(
        "Restauración completada. Recarga la aplicación para actualizar todas las pantallas."
      );

      setRespaldoPendiente(null);
      setResumen(null);
      setNombreArchivo("");
    } catch (error) {
      console.error(
        "Error al restaurar el respaldo:",
        error
      );

            // Intentar recuperar los datos anteriores.
            for (const clave of CLAVES_RESPALDO) {
              try {
                const valor = anteriores[clave];
      
                if (valor === null) {
                  localStorage.removeItem(clave);
                } else {
                  localStorage.setItem(clave, valor);
                }
              } catch (errorRecuperacion) {
                console.error(
                  "No se pudo recuperar una sección anterior:",
                  clave,
                  errorRecuperacion
                );
              }
            }
      
            // Recuperar el manifiesto LSC50 una sola vez.
            try {
              const manifiesto =
                anteriores[CLAVE_MANIFIESTO_LSC50];
      
              if (manifiesto === null) {
                localStorage.removeItem(
                  CLAVE_MANIFIESTO_LSC50
                );
              } else if (typeof manifiesto === "string") {
                localStorage.setItem(
                  CLAVE_MANIFIESTO_LSC50,
                  manifiesto
                );
              }
            } catch (errorRecuperacion) {
              console.error(
                "No se pudo recuperar el manifiesto LSC50:",
                errorRecuperacion
              );
            }

      setMensaje(
        "La restauración tuvo un problema. Se intentó recuperar el contenido anterior."
      );
    }
  }

  return (
    <section className="panel">
      <h2>Respaldo y protección de datos</h2>

      <p>
        Guarda una copia de los datos de LSC Conecta
        para proteger tus registros y trasladarlos
        posteriormente a otro dispositivo.
      </p>

      <div className="lsc-backup-section">
        <h3>Descargar respaldo completo</h3>

        <p>
        Incluye muestras, secuencias guardadas, trayectorias,
revisiones lingüísticas, expedientes de procedencia
y registros individuales del inventario LSC50.
        </p>

        <button
          type="button"
          onClick={descargarRespaldo}
          disabled={procesando}
        >
          Descargar respaldo JSON
        </button>
      </div>

      <div className="lsc-backup-section">
        <h3>Verificar y restaurar respaldo</h3>

        <p>
          Selecciona un archivo de respaldo de LSC Conecta.
          Primero comprobaremos su estructura antes de
          permitir la restauración.
        </p>

        <label htmlFor="lsc-backup-file">
          Seleccionar archivo JSON
        </label>

        <input
          id="lsc-backup-file"
          type="file"
          accept=".json,application/json"
          onChange={seleccionarArchivo}
          disabled={procesando}
        />

        {procesando && (
          <p>Verificando archivo...</p>
        )}

        {nombreArchivo && (
          <p>
            <strong>Archivo:</strong> {nombreArchivo}
          </p>
        )}

{resumen && (
          <div className="lsc-backup-summary">
            <h4>Contenido identificado</h4>

            <ul>
              <li>
                Registros del inventario LSC50:{" "}
                {resumen.registrosLSC50}
              </li>

              <li>
                Muestras: {resumen.muestras}
              </li>

              <li>
                Trayectorias: {resumen.trayectorias}
              </li>

              <li>
                Revisiones lingüísticas: {resumen.revisiones}
              </li>

              <li>
                Expedientes de procedencia: {resumen.expedientes}
              </li>

              <li>
                Secuencias guardadas: {resumen.secuencias}
              </li>
            </ul>
          </div>
        )}

        {respaldoPendiente && (
          <button
            type="button"
            onClick={restaurarRespaldo}
            disabled={procesando}
          >
            Restaurar datos del respaldo
          </button>
        )}
      </div>

      {mensaje && (
        <p role="status" aria-live="polite">
          {mensaje}
        </p>
      )}

      <p>
        <strong>Importante:</strong> la restauración
        reemplaza los datos locales incluidos en el
        respaldo. Descarga primero una copia actual.
        Los archivos de respaldo pueden contener muestras
        y metadatos privados; consérvalos en un lugar seguro.
      </p>
    </section>
  );
}
