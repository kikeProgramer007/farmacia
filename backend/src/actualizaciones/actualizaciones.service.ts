import { Injectable, Logger, ServiceUnavailableException, type OnModuleDestroy, type OnModuleInit } from '@nestjs/common';
import { compararVersiones, versionSistema } from '../common/version.js';
import { SISTEMA, urlLicencias } from '../licencia/clave-publica.js';

const CADA_6_HORAS = 6 * 60 * 60 * 1000;

/** Última versión publicada en el servicio de Bitsys (apilicencias.bitsys.com.bo). */
export interface VersionNueva {
  version: string;
  notas: string;
  /** true = corrige algo importante: el aviso no se puede ocultar. */
  obligatoria: boolean;
  publicadaEn: string | null;
  tamano: number;
  /** Enlace directo para descargar el instalador. */
  descarga: string;
}

export interface EstadoVersion {
  /** Versión instalada en esta PC servidor. */
  actual: string;
  /** Versión más nueva disponible (null si esta es la última o todavía no se pudo consultar). */
  nueva: VersionNueva | null;
  /** Última vez que se consultó con éxito (null = nunca, ej: sin internet). */
  revisadoEn: string | null;
}

@Injectable()
export class ActualizacionesService implements OnModuleInit, OnModuleDestroy {
  private readonly log = new Logger('Actualizaciones');
  private nueva: VersionNueva | null = null;
  private revisadoEn: Date | null = null;
  private temporizadores: NodeJS.Timeout[] = [];

  onModuleInit() {
    if (process.env.ACTUALIZACIONES_AUTOMATICAS === 'false') return;
    // Al rato de arrancar (no demora el inicio) y luego cada 6 horas. Sin internet no pasa nada.
    const primera = setTimeout(() => void this.revisarEnSilencio(), 30_000);
    const siguientes = setInterval(() => void this.revisarEnSilencio(), CADA_6_HORAS);
    primera.unref();
    siguientes.unref();
    this.temporizadores = [primera, siguientes];
  }

  onModuleDestroy() {
    this.temporizadores.forEach((t) => clearTimeout(t));
  }

  estado(): EstadoVersion {
    const actual = versionSistema();
    const nueva = this.nueva && compararVersiones(this.nueva.version, actual) > 0 ? this.nueva : null;
    return { actual, nueva, revisadoEn: this.revisadoEn?.toISOString() ?? null };
  }

  /** Consulta ahora al servicio de Bitsys ("Buscar actualizaciones"). */
  async revisar(): Promise<EstadoVersion> {
    const actual = versionSistema();
    const parametros = new URLSearchParams({ sistema: SISTEMA });
    if (/^\d+\.\d+\.\d+$/.test(actual)) parametros.set('actual', actual);

    let datos: (Partial<VersionNueva> & { version: string | null }) | null;
    try {
      const r = await fetch(`${urlLicencias()}/api/v1/versiones/ultima?${parametros}`, { headers: { Accept: 'application/json' }, signal: AbortSignal.timeout(15_000) });
      if (!r.ok) throw new Error(`respondió ${r.status}`);
      datos = (await r.json()) as typeof datos;
    } catch (error) {
      throw new ServiceUnavailableException({
        message: 'No se pudo consultar si hay versiones nuevas. Revisa la conexión a internet.',
        detalle: error instanceof Error ? error.message : String(error),
      });
    }

    this.revisadoEn = new Date();
    this.nueva = datos?.version
      ? {
          version: datos.version,
          notas: datos.notas ?? '',
          obligatoria: Boolean(datos.obligatoria),
          publicadaEn: datos.publicadaEn ?? null,
          tamano: datos.tamano ?? 0,
          descarga: datos.descarga ?? '',
        }
      : null;
    const estado = this.estado();
    if (estado.nueva) this.log.log(`Hay una versión nueva: ${estado.nueva.version} (instalada: ${actual})`);
    return estado;
  }

  private async revisarEnSilencio() {
    try {
      await this.revisar();
    } catch {
      /* sin internet: se intenta de nuevo en 6 horas */
    }
  }
}
