import { useState } from 'react';
import { Controller, useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Campo } from '@/shared/ui/Campo';
import { Interruptor } from '@/shared/ui/Interruptor';
import { Modal } from '@/shared/ui/Modal';
import { notificar } from '@/shared/lib/notificar';
import { marcarErroresDeCampos } from '@/shared/lib/errores';
import { useLaboratorios, usePresentaciones, useTipos } from '@/features/catalogos/hooks';
import { useGuardarProducto } from './hooks';
import { SelectorCatalogo } from './SelectorCatalogo';
import { ControlCantidad } from '@/shared/ui/ControlCantidad';
import {
  CAMPOS_PRODUCTO,
  formularioAPayload,
  productoAFormulario,
  productoFormSchema,
  productoVacio,
  type ProductoForm,
} from './schema';
import type { Producto } from './types';
import { CampoFecha } from '@/shared/ui/CampoFecha';
import { SelectorImagen, type CambioImagen } from './SelectorImagen';
import { productosApi } from './api';
import { productosKeys } from './hooks';
import { useQueryClient } from '@tanstack/react-query';

interface Props {
  /** Producto en edición; null = registrar uno nuevo. */
  producto: Producto | null;
  onCerrar: () => void;
}

const FORM_ID = 'form-producto';

export function ProductoModal({ producto, onCerrar }: Props) {
  const tipos = useTipos();
  const presentaciones = usePresentaciones();
  const laboratorios = useLaboratorios();
  const guardar = useGuardarProducto();
  const editando = producto !== null;

  const {
    register,
    handleSubmit,
    setError,
    control,
    formState: { errors },
  } = useForm<ProductoForm>({
    resolver: zodResolver(productoFormSchema),
    defaultValues: producto ? productoAFormulario(producto) : productoVacio,
  });
  const controlarVencimiento = useWatch({ control, name: 'controlarVencimiento' });
  const cargarStock = useWatch({ control, name: 'cargarStock' });
  const venderSuelto = useWatch({ control, name: 'venderSuelto' });
  const porEnvase = Number(useWatch({ control, name: 'unidadesPorEnvase' })) || 1;
  const cantidadInicial = Number(useWatch({ control, name: 'cantidad' })) || 0;

  const [imagen, setImagen] = useState<CambioImagen>({ tipo: 'ninguno' });
  const queryClient = useQueryClient();

  const enviar = handleSubmit(async (formulario) => {
    let guardado;
    try {
      guardado = await guardar.mutateAsync({ id: producto?.id ?? null, datos: formularioAPayload(formulario, !editando) });
    } catch (error) {
      notificar.error(marcarErroresDeCampos(error, setError, CAMPOS_PRODUCTO) ? 'Revisa los campos marcados' : error);
      return;
    }
    // La foto se sube después de guardar el producto (un producto nuevo recién ahí tiene id).
    try {
      if (imagen.tipo === 'nueva') await productosApi.subirImagen(guardado.id, imagen.archivo);
      if (imagen.tipo === 'quitar') await productosApi.quitarImagen(guardado.id);
      if (imagen.tipo !== 'ninguno') void queryClient.invalidateQueries({ queryKey: productosKeys.todos });
      notificar.exito(editando ? 'Producto actualizado' : 'Producto registrado');
    } catch (error) {
      notificar.error(error, 'El producto se guardó, pero no la foto');
    }
    onCerrar();
  });

  const faltanCatalogos =
    [tipos.data, presentaciones.data, laboratorios.data].some((lista) => lista && lista.length === 0);

  return (
    <Modal
      abierto
      tamano="lg"
      icono={editando ? 'pencil' : 'plus-circle'}
      titulo={editando ? `Editar producto` : 'Nuevo producto'}
      ocupado={guardar.isPending}
      onCerrar={onCerrar}
      pie={
        <>
          <button type="button" className="btn btn-sm btn-default" onClick={onCerrar} disabled={guardar.isPending}>
            <i className="ace-icon fa fa-times" aria-hidden="true" /> Cancelar
          </button>
          <button type="submit" form={FORM_ID} className="btn btn-sm btn-primary" disabled={guardar.isPending}>
            <i className={`ace-icon fa ${guardar.isPending ? 'fa-spinner fa-spin' : 'fa-check'}`} aria-hidden="true" />{' '}
            {editando ? 'Guardar cambios' : 'Registrar'}
          </button>
        </>
      }
    >
      {faltanCatalogos && (
        <div className="alert alert-warning">
          <i className="ace-icon fa fa-exclamation-triangle" aria-hidden="true" /> Falta registrar algún tipo, presentación o
          laboratorio: créalo con el botón <strong>Nuevo</strong> junto a cada campo.
        </div>
      )}
      <form id={FORM_ID} onSubmit={enviar} noValidate autoComplete="off">
        <h4 className="header smaller lighter blue">
          <i className="ace-icon fa fa-info-circle" aria-hidden="true" /> Datos del producto
        </h4>
        <div className="row">
          <div className="col-sm-3 col-foto-producto">
            <SelectorImagen actual={producto?.imagen ?? null} cambio={imagen} onCambiar={setImagen} />
          </div>
          <div className="col-sm-9">
            <Campo id="codigo" etiqueta="Código de barras" error={errors.codigo?.message}>
              <span className="input-icon input-icon-right block">
                <input id="codigo" className="form-control" placeholder="Escanea o escribe el código" {...register('codigo')} />
                <i className="ace-icon fa fa-barcode" aria-hidden="true" />
              </span>
            </Campo>
            <Campo id="descripcion" etiqueta="Nombre del producto" error={errors.descripcion?.message}>
              <input id="descripcion" className="form-control" placeholder="Ej: Paracetamol 500 mg" {...register('descripcion')} />
            </Campo>
          </div>
        </div>
        <div className="row">
          <div className="col-sm-4">
            <Campo id="tipoId" etiqueta="Tipo" error={errors.tipoId?.message}>
              <Controller control={control} name="tipoId" render={({ field, fieldState }) => (
                <SelectorCatalogo catalogo="tipos" id="tipoId" valor={field.value} onCambiar={field.onChange} invalido={fieldState.invalid} />
              )} />
            </Campo>
          </div>
          <div className="col-sm-4">
            <Campo id="presentacionId" etiqueta="Presentación" error={errors.presentacionId?.message}>
              <Controller control={control} name="presentacionId" render={({ field, fieldState }) => (
                <SelectorCatalogo catalogo="presentaciones" id="presentacionId" valor={field.value} onCambiar={field.onChange} invalido={fieldState.invalid} />
              )} />
            </Campo>
          </div>
          <div className="col-sm-4">
            <Campo id="laboratorioId" etiqueta="Laboratorio" error={errors.laboratorioId?.message}>
              <Controller control={control} name="laboratorioId" render={({ field, fieldState }) => (
                <SelectorCatalogo catalogo="laboratorios" id="laboratorioId" valor={field.value} onCambiar={field.onChange} invalido={fieldState.invalid} />
              )} />
            </Campo>
          </div>
        </div>

        <h4 className="header smaller lighter blue">
          <i className="ace-icon fa fa-tag" aria-hidden="true" /> Precio y stock mínimo
        </h4>
        <div className="row">
          <div className="col-sm-4">
            <Campo id="precio" etiqueta="Precio de venta" error={errors.precio?.message}>
              <div className="input-group">
                <span className="input-group-addon">Bs</span>
                <input id="precio" className="form-control" inputMode="decimal" placeholder="0.00" {...register('precio')} />
              </div>
            </Campo>
          </div>
          <div className="col-sm-4">
            <Campo id="stockMinimo" etiqueta={porEnvase > 1 ? 'Stock mínimo (en unidades)' : 'Stock mínimo (aviso de stock bajo)'} error={errors.stockMinimo?.message}>
              <Controller control={control} name="stockMinimo" render={({ field, fieldState }) => (
                <ControlCantidad id="stockMinimo" etiqueta="Stock mínimo" min={0} max={100000} ancho="bloque" invalido={fieldState.invalid}
                  valor={field.value === '' ? '' : Number(field.value)} onCambiar={(v) => field.onChange(String(v))} />
              )} />
            </Campo>
          </div>
          {editando && (
            <div className="col-sm-4">
              <p className="nota-stock">
                <i className="ace-icon fa fa-info-circle blue" aria-hidden="true" /> El stock se carga con <strong>Compras</strong> y se
                corrige con un <strong>ajuste</strong> en sus lotes.
              </p>
            </div>
          )}
        </div>

        <h4 className="header smaller lighter blue">
          <i className="ace-icon fa fa-scissors" aria-hidden="true" /> Venta por unidad suelta
        </h4>
        <div className="row">
          <div className="col-sm-4">
            <Campo id="unidadesPorEnvase" etiqueta="Unidades que trae el envase" error={errors.unidadesPorEnvase?.message}>
              <Controller control={control} name="unidadesPorEnvase" render={({ field, fieldState }) => (
                <ControlCantidad id="unidadesPorEnvase" etiqueta="Unidades por envase" min={1} max={10000} ancho="bloque" invalido={fieldState.invalid}
                  valor={field.value === '' ? '' : Number(field.value)} onCambiar={(v) => field.onChange(String(v))} />
              )} />
            </Campo>
          </div>
          <div className="col-sm-4">
            <div className="form-group form-group-sm interruptor-alineado">
              <Interruptor id="venderSuelto" etiqueta="Se vende también por unidad" {...register('venderSuelto')} />
            </div>
          </div>
          {venderSuelto && (
            <div className="col-sm-4">
              <Campo id="precioUnidad" etiqueta="Precio por unidad suelta" error={errors.precioUnidad?.message}>
                <div className="input-group">
                  <span className="input-group-addon">Bs</span>
                  <input id="precioUnidad" className="form-control" inputMode="decimal" placeholder="0.00" {...register('precioUnidad')} />
                </div>
              </Campo>
            </div>
          )}
        </div>
        {porEnvase > 1 && (
          <p className="text-muted nota-stock">
            El stock se cuenta en unidades: 1 envase = {porEnvase} unidades. Las compras se cargan por envase.
          </p>
        )}

        {!editando && (
          <>
            <h4 className="header smaller lighter blue">
              <i className="ace-icon fa fa-cubes" aria-hidden="true" /> Stock inicial
            </h4>
            <Interruptor id="cargarStock" etiqueta="Ya tengo este producto en estantería (cargar su primer lote)" {...register('cargarStock')} />
            {cargarStock && (
              <div className="row margin-top-5">
                <div className="col-sm-3 col-xs-6">
                  <Campo id="cantidad" etiqueta={porEnvase > 1 ? `Envases (= ${cantidadInicial * porEnvase} unid.)` : 'Cantidad'} error={errors.cantidad?.message}>
                    <Controller control={control} name="cantidad" render={({ field, fieldState }) => (
                      <ControlCantidad id="cantidad" etiqueta="Cantidad del stock inicial" ancho="bloque" invalido={fieldState.invalid}
                        valor={field.value === '' ? '' : Number(field.value)} onCambiar={(v) => field.onChange(String(v))} />
                    )} />
                  </Campo>
                </div>
                <div className="col-sm-3 col-xs-6">
                  <Campo id="costo" etiqueta={porEnvase > 1 ? 'Costo por envase (opcional)' : 'Costo unitario (opcional)'} error={errors.costo?.message}>
                    <div className="input-group">
                      <span className="input-group-addon">Bs</span>
                      <input id="costo" className="form-control" inputMode="decimal" placeholder="0.00" {...register('costo')} />
                    </div>
                  </Campo>
                </div>
                <div className="col-sm-3 col-xs-6">
                  <div className={`form-group form-group-sm${errors.vencimiento ? ' has-error' : ''}`}>
                    <Interruptor id="controlarVencimiento" etiqueta="Vence" {...register('controlarVencimiento')} />
                    {controlarVencimiento && (
                      <>
                        <label className="sr-only" htmlFor="vencimiento">Fecha de vencimiento</label>
                        <Controller
                          control={control}
                          name="vencimiento"
                          render={({ field }) => (
                            <CampoFecha id="vencimiento" className="margin-top-5" valor={field.value ?? ''} onCambiar={field.onChange} />
                          )}
                        />
                      </>
                    )}
                    {errors.vencimiento && <span className="help-block" role="alert">{errors.vencimiento.message}</span>}
                  </div>
                </div>
                <div className="col-sm-3 col-xs-6">
                  <Campo id="numeroLote" etiqueta="N° de lote (opcional)" error={errors.numeroLote?.message}>
                    <input id="numeroLote" className="form-control" placeholder="Ej: L-2231" {...register('numeroLote')} />
                  </Campo>
                </div>
              </div>
            )}
            <p className="text-muted nota-stock">
              Lo que llegue después se registra en <strong>Compras</strong>: cada compra crea un lote nuevo con su vencimiento.
            </p>
          </>
        )}
      </form>
    </Modal>
  );
}
