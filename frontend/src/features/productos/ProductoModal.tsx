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
import { InputMonto } from '@/shared/ui/InputMonto';
import {
  CAMPOS_PRODUCTO,
  formularioAPayload,
  gananciaDe,
  productoAFormulario,
  productoFormSchema,
  productoVacio,
  type ProductoForm,
} from './schema';
import type { Producto } from './types';
import { EMPAQUES, nombreEmpaque } from './empaques';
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
  const venderPorTira = useWatch({ control, name: 'venderPorTira' });
  const nombre = nombreEmpaque(useWatch({ control, name: 'empaque' })).toLowerCase();
  const precioVenta = useWatch({ control, name: 'precio' });
  const precioCompra = useWatch({ control, name: 'precioCompra' });
  const ganancia = gananciaDe(precioVenta ?? '', precioCompra ?? '');

  const [imagen, setImagen] = useState<CambioImagen>({ tipo: 'ninguno' });
  const queryClient = useQueryClient();

  const enviar = handleSubmit(async (formulario) => {
    let guardado;
    try {
      guardado = await guardar.mutateAsync({ id: producto?.id ?? null, datos: formularioAPayload(formulario) });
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
            <Campo id="descripcion" etiqueta="Nombre comercial" error={errors.descripcion?.message}>
              <input id="descripcion" className="form-control" placeholder="Ej: Mebidox 600 mg" {...register('descripcion')} />
            </Campo>
            <Campo id="nombreGenerico" etiqueta="Nombre genérico (opcional)" error={errors.nombreGenerico?.message}>
              <input id="nombreGenerico" className="form-control" placeholder="Ej: Ibuprofeno" {...register('nombreGenerico')} />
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

        <div className="row">
          <div className="col-sm-6 col-md-3">
            <Campo id="precioCompra" etiqueta="Precio de compra" error={errors.precioCompra?.message}>
              <div className="input-group">
                <span className="input-group-addon">Bs</span>
                <InputMonto id="precioCompra" className="form-control" placeholder="0.00" {...register('precioCompra')} />
              </div>
            </Campo>
          </div>
          <div className="col-sm-6 col-md-3">
            <Campo id="precio" etiqueta="Precio de venta" error={errors.precio?.message}>
              <div className="input-group">
                <span className="input-group-addon">Bs</span>
                <InputMonto id="precio" className="form-control" placeholder="0.00" {...register('precio')} />
              </div>
            </Campo>
          </div>
          <div className="col-sm-6 col-md-3">
            <Campo id="ganancia" etiqueta="Ganancia">
              <input
                id="ganancia"
                className="form-control"
                readOnly
                tabIndex={-1}
                aria-readonly="true"
                value={ganancia ? `Bs ${ganancia.monto.toFixed(2)}${ganancia.porcentaje === null ? '' : ` (${ganancia.porcentaje.toFixed(0)}%)`}` : ''}
                placeholder="—"
              />
            </Campo>
          </div>
          <div className="col-sm-6 col-md-3">
            <Campo id="stockMinimo" etiqueta="Stock mínimo" error={errors.stockMinimo?.message}>
              <Controller control={control} name="stockMinimo" render={({ field, fieldState }) => (
                <ControlCantidad id="stockMinimo" etiqueta="Stock mínimo" min={0} max={100000} ancho="bloque" invalido={fieldState.invalid}
                  valor={field.value === '' ? '' : Number(field.value)} onCambiar={(v) => field.onChange(String(v))} />
              )} />
            </Campo>
          </div>
        </div>

        <div className="form-group form-group-sm">
          <Interruptor id="venderPorTira" etiqueta="También se vende por empaque" {...register('venderPorTira')} />
        </div>
        {venderPorTira && (
          <div className="row">
            <div className="col-sm-4">
              <Campo id="empaque" etiqueta="Empaque" error={errors.empaque?.message}>
                <select id="empaque" className="form-control" {...register('empaque')}>
                  {EMPAQUES.map((e) => <option key={e.valor} value={e.valor}>{e.nombre}</option>)}
                </select>
              </Campo>
            </div>
            <div className="col-sm-4">
              <Campo id="unidadesPorTira" etiqueta={`Unidades por ${nombre}`} error={errors.unidadesPorTira?.message}>
                <Controller control={control} name="unidadesPorTira" render={({ field, fieldState }) => (
                  <ControlCantidad id="unidadesPorTira" etiqueta={`Unidades por ${nombre}`} min={2} max={10000} ancho="bloque" invalido={fieldState.invalid}
                    valor={field.value === '' ? '' : Number(field.value)} onCambiar={(v) => field.onChange(String(v))} />
                )} />
              </Campo>
            </div>
            <div className="col-sm-4">
              <Campo id="precioTira" etiqueta={`Precio por ${nombre}`} error={errors.precioTira?.message}>
                <div className="input-group">
                  <span className="input-group-addon">Bs</span>
                  <InputMonto id="precioTira" className="form-control" placeholder="0.00" {...register('precioTira')} />
                </div>
              </Campo>
            </div>
          </div>
        )}

        <p className="help-block">
          El stock se carga con <strong>Compras</strong> y se corrige con un <strong>ajuste</strong> desde el catálogo.
          {venderPorTira ? ` Vender ${nombre === 'tira' ? 'una' : 'un'} ${nombre} descuenta esas unidades.` : ''}
        </p>
      </form>
    </Modal>
  );
}
