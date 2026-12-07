
import { useMemo, useState } from "react";
import { etiquetasLSC50 } from "../data/lsc50Labels";
import {
  cargarManifiestoLSC50,
  type ModalidadArchivoLSC50,
  type RegistroArchivoLSC50,
} from "../data/lsc50Manifest";

const modalidadesMuestra: {
  id: ModalidadArchivoLSC50;
  nombre: string;
  esperados: number;
}[] = [
  { id: "color_face", nombre: "Vídeo RGB del rostro", esperados: 1000 },
  { id: "color_body", nombre: "Vídeo RGB del cuerpo", esperados: 1000 },
  { id: "gray_depth", nombre: "Vídeo de profundidad", esperados: 1000 },
  { id: "gray_ir", nombre: "Vídeo infrarrojo", esperados: 1000 },
  { id: "face_landmarks", nombre: "Landmarks del rostro", esperados: 1000 },
  { id: "body_landmarks", nombre: "Landmarks del cuerpo", esperados: 1000 },
  { id: "hands_landmarks", nombre: "Landmarks de las manos", esperados: 1000 },
];

type GrupoMuestra = {
  codigoClase: string;
  modalidades: Set<string>;
};

function obtenerClaveMuestra(
  registro: RegistroArchivoLSC50
): string {
  return [
    registro.codigoClase,
    registro.codigoParticipante,
    registro.codigoRepeticion,
  ].join("_");
}

export default function LSC50CoverageAudit() {
  const [registros, setRegistros] = useState<
    RegistroArchivoLSC50[]
  >(() => cargarManifiestoLSC50());

  const auditoria = useMemo(() => {
    const grupos = new Map<string, GrupoMuestra>();

    const porModalidad = modalidadesMuestra.map(
      (modalidad) => {
        const archivos = registros.filter(
          (registro) => registro.modalidad === modalidad.id
        );

        const frecuencias = new Map<string, number>();

        for (const registro of archivos) {
          const clave = obtenerClaveMuestra(registro);

          frecuencias.set(
            clave,
            (frecuencias.get(clave) ?? 0) + 1
          );

          const grupo = grupos.get(clave) ?? {
            codigoClase: registro.codigoClase,
            modalidades: new Set<string>(),
          };

          grupo.modalidades.add(registro.modalidad);
          grupos.set(clave, grupo);
        }

        const muestrasUnicas = frecuencias.size;

        const duplicados = Array.from(
          frecuencias.values()
        ).reduce(
          (total, cantidad) =>
            total + Math.max(0, cantidad - 1),
          0
        );

        return {
          ...modalidad,
          registrados: archivos.length,
          muestrasUnicas,
          duplicados,
          porcentaje: Math.min(
            100,
            (muestrasUnicas / modalidad.esperados) * 100
          ),
        };
      }
    );

    const gruposMuestra = Array.from(grupos.entries());

    const completas = gruposMuestra.filter(
      ([, grupo]) =>
        grupo.modalidades.size === modalidadesMuestra.length
    ).length;

    const incompletas = gruposMuestra.filter(
      ([, grupo]) =>
        grupo.modalidades.size < modalidadesMuestra.length
    );

    const porClase = etiquetasLSC50.map((etiqueta) => {
      const muestras = gruposMuestra.filter(
        ([, grupo]) =>
          grupo.codigoClase === etiqueta.codigo
      );

      const completasClase = muestras.filter(
        ([, grupo]) =>
          grupo.modalidades.size === modalidadesMuestra.length
      ).length;

      return {
        codigo: etiqueta.codigo,
        concepto: etiqueta.concepto,
        muestras: muestras.length,
        completas: completasClase,
        incompletas: muestras.length - completasClase,
      };
    });

    return {
      porModalidad,
      totalRegistros: registros.filter(
        (registro) =>
          modalidadesMuestra.some(
            (modalidad) =>
              modalidad.id === registro.modalidad
          )
      ).length,
      totalMuestras: grupos.size,
      completas,
      incompletas,
      porClase,
    };
  }, [registros]);

  function actualizarAuditoria() {
    setRegistros(cargarManifiestoLSC50());
  }

  const totalDuplicados = auditoria.porModalidad.reduce(
    (total, modalidad) => total + modalidad.duplicados,
    0
  );

  return (
    <section className="lsc50-coverage-audit">
      <h3>Auditoría de cobertura del inventario LSC50</h3>

      <p>
        Compara los metadatos registrados con la estructura
        publicada del conjunto de datos. Esta auditoría no
        comprueba que los videos o CSV estén físicamente
        disponibles: comprueba los registros importados.
      </p>

      <button
        type="button"
        onClick={actualizarAuditoria}
      >
        Actualizar auditoría
      </button>

      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(130px, 1fr))",
          gap: "10px",
          margin: "16px 0",
        }}
      >
        <article>
          <strong>{auditoria.totalRegistros}</strong>
          <p>Registros de las 7 modalidades</p>
        </article>

        <article>
          <strong>{auditoria.totalMuestras}</strong>
          <p>Muestras identificadas</p>
        </article>

        <article>
          <strong>{auditoria.completas}</strong>
          <p>Muestras con 7 modalidades</p>
        </article>

        <article>
          <strong>{auditoria.incompletas.length}</strong>
          <p>Muestras con modalidades faltantes</p>
        </article>
      </div>

      <h4>Cobertura por modalidad</h4>

      {auditoria.porModalidad.map((modalidad) => (
        <article
          key={modalidad.id}
          style={{
            border: "1px solid var(--border-color, #ccc)",
            borderRadius: "8px",
            padding: "12px",
            marginBottom: "10px",
          }}
        >
          <strong>{modalidad.nombre}</strong>

          <p>
            Registros importados: {modalidad.registrados}
          </p>

          <p>
            Muestras únicas: {modalidad.muestrasUnicas} de{" "}
            {modalidad.esperados}
          </p>

          <div
            style={{
              height: "10px",
              background: "var(--border-color, #ddd)",
              borderRadius: "8px",
              overflow: "hidden",
            }}
          >
            <div
              style={{
                width: `${modalidad.porcentaje}%`,
                height: "100%",
                background: "#27845b",
              }}
            />
          </div>

          <small>
            Muestras únicas: {modalidad.muestrasUnicas}.
            {" "}Registros repetidos: {modalidad.duplicados}.
          </small>
        </article>
      ))}

      <h4>Integridad de las muestras</h4>

      <p>
        Una muestra se considera completa cuando su mismo
        identificador aparece en las cuatro modalidades de
        video y las tres modalidades de landmarks.
      </p>

      <p>
        <strong>Muestras completas:</strong>{" "}
        {auditoria.completas}
      </p>

      <p>
        <strong>Muestras incompletas:</strong>{" "}
        {auditoria.incompletas.length}
      </p>

      <p>
        <strong>Duplicados por identificador y modalidad:</strong>{" "}
        {totalDuplicados}
      </p>

      {auditoria.incompletas.length > 0 && (
        <details>
          <summary>
            Consultar muestras incompletas
          </summary>

          <ul>
            {auditoria.incompletas
              .slice(0, 50)
              .map(([clave, grupo]) => {
                const faltantes = modalidadesMuestra
                  .filter(
                    (modalidad) =>
                      !grupo.modalidades.has(modalidad.id)
                  )
                  .map((modalidad) => modalidad.nombre);

                return (
                  <li key={clave}>
                    <strong>{clave}</strong>
                    <br />
                    Faltan: {faltantes.join(", ")}
                  </li>
                );
              })}
          </ul>

          {auditoria.incompletas.length > 50 && (
            <p>
              Se muestran las primeras 50 muestras incompletas.
            </p>
          )}
        </details>
      )}

      <h4>Cobertura por clase</h4>

      <p>
        Esta tabla muestra cuántas muestras distintas aparecen
        registradas para cada clase. No presupone una cantidad
        fija de repeticiones por clase.
      </p>

      <div style={{ overflowX: "auto" }}>
        <table
          style={{
            width: "100%",
            borderCollapse: "collapse",
          }}
        >
          <thead>
            <tr>
              <th style={{ textAlign: "left", padding: "8px" }}>
                Código
              </th>
              <th style={{ textAlign: "left", padding: "8px" }}>
                Concepto
              </th>
              <th style={{ textAlign: "right", padding: "8px" }}>
                Muestras
              </th>
              <th style={{ textAlign: "right", padding: "8px" }}>
                Completas
              </th>
              <th style={{ textAlign: "right", padding: "8px" }}>
                Incompletas
              </th>
            </tr>
          </thead>

          <tbody>
            {auditoria.porClase.map((clase) => (
              <tr key={clase.codigo}>
                <td style={{ padding: "8px" }}>
                  {clase.codigo}
                </td>
                <td style={{ padding: "8px" }}>
                  {clase.concepto}
                </td>
                <td style={{ textAlign: "right", padding: "8px" }}>
                  {clase.muestras}
                </td>
                <td style={{ textAlign: "right", padding: "8px" }}>
                  {clase.completas}
                </td>
                <td style={{ textAlign: "right", padding: "8px" }}>
                  {clase.incompletas}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <h4>Alcance de esta auditoría</h4>

      <p>
        Las mediciones IMU se mantienen fuera del cálculo
        de las siete modalidades porque tienen una estructura
        documental distinta. Tampoco se cuentan los archivos
        auxiliares INFO como muestras.
      </p>

      <p>
        Los resultados reflejan exclusivamente los metadatos
        importados en este navegador. No certifican la
        integridad del contenido audiovisual, la calidad
        lingüística ni los permisos de entrenamiento.
      </p>
    </section>
  );
}
