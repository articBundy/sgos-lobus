/**
 * SGOS-LOBUS | Motor Desacoplado de Vista Previa e Impresion (js/documents.js)
 * Arquitectura: Blob URL + rel="noopener noreferrer" | Cero dependencias
 */
(function (global) {
  'use strict';

  const { State } = global.SIGOS;

  function escapeHtml(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  const DOCUMENT_PREVIEW_CSS = `
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body {
      font-family: Arial, Helvetica, sans-serif;
      color: #000;
      -webkit-print-color-adjust: exact;
      print-color-adjust: exact;
    }
    @media screen {
      body {
        background: #525659;
        padding-top: 52px;
        padding-bottom: 24px;
        display: flex;
        flex-direction: column;
        align-items: center;
      }
      .preview-toolbar {
        position: fixed;
        top: 0;
        left: 0;
        right: 0;
        height: 44px;
        background: #0f294a;
        color: #fff;
        display: flex;
        align-items: center;
        justify-content: space-between;
        padding: 0 18px;
        box-shadow: 0 2px 8px rgba(0,0,0,0.35);
        z-index: 1000;
        font-family: 'Segoe UI', Tahoma, Arial, sans-serif;
        font-size: 13px;
      }
      .toolbar-actions { display: flex; gap: 8px; }
      .tb-btn {
        border: none;
        border-radius: 4px;
        padding: 6px 14px;
        font-size: 12.5px;
        font-weight: 600;
        cursor: pointer;
      }
      .tb-btn-print { background: #16a34a; color: #fff; }
      .tb-btn-print:hover { background: #15803d; }
      .tb-btn-close { background: #475569; color: #fff; }
      .tb-btn-close:hover { background: #334155; }
      .print-sheet {
        background: #fff;
        margin-bottom: 18px;
        box-shadow: 0 4px 16px rgba(0,0,0,0.45);
      }
    }
    @media print {
      @page { size: letter portrait; margin: 0; }
      html, body {
        width: 21.59cm;
        background: #fff !important;
        padding: 0 !important;
        margin: 0 !important;
      }
      .preview-toolbar { display: none !important; }
      .print-sheet {
        box-shadow: none !important;
        margin: 0 !important;
      }
    }
    .print-sheet {
      width: 21.59cm;
      height: 27.94cm;
      padding: 0.95cm 1.2cm;
      position: relative;
      overflow: hidden;
      page-break-after: always;
    }
    .print-sheet:last-child { page-break-after: auto; }
    .p-title-main { text-align: center; font-size: 16pt; font-weight: 700; letter-spacing: 0.2px; margin-bottom: 1px; }
    .p-subtitle { text-align: center; font-size: 11pt; font-weight: 400; margin-bottom: 4px; }
    .p-folio-row { text-align: right; font-size: 10.5pt; font-weight: 700; margin-bottom: 5px; }
    .p-sec-header { text-align: center; font-size: 10.5pt; font-weight: 700; text-decoration: underline; margin: 6px 0 4px 0; }
    table.p-grid { width: 100%; border-collapse: collapse; table-layout: fixed; font-size: 8.2pt; }
    table.p-grid td, table.p-grid th { border: 1px solid #000; padding: 3.5px 5px; vertical-align: middle; word-wrap: break-word; }
    table.p-grid td.lbl { font-weight: 700; text-align: left; }
    table.p-grid td.val { text-align: center; font-style: italic; }
    table.p-grid td.gap { border-top: none; border-bottom: none; width: 2%; padding: 0; }
    .p-falla-box { border: 1px solid #000; height: 1.55cm; padding: 4px 8px; text-align: center; font-size: 8.5pt; font-style: italic; display: flex; align-items: center; justify-content: center; overflow: hidden; }
    .p-legal-box { border: 1px solid #000; padding: 4px 6px; margin-top: 6px; font-size: 5.8pt; font-weight: 700; line-height: 1.25; text-align: justify; }
    .p-legal-box p { margin-bottom: 3px; }
    .p-legal-box p:last-child { margin-bottom: 0; }
    table.p-sign { width: 100%; border-collapse: collapse; margin-top: 6px; font-size: 8.2pt; }
    table.p-sign td { border: 1px solid #000; width: 50%; text-align: center; }
    table.p-sign tr.sign-space td { height: 0.78cm; }
    table.p-sign tr.sign-label td { padding: 3px; }
    .p-cut-line { position: absolute; top: 17.65cm; left: 1.2cm; right: 1.2cm; border-top: 2px dashed #000; }
    .p-talon-area { position: absolute; top: 17.85cm; left: 1.2cm; right: 1.2cm; }
    .p-talon-title { text-align: center; font-size: 14pt; font-weight: 700; line-height: 1.05; }
    .p-talon-sub { text-align: center; font-size: 10pt; margin-bottom: 3px; }
    .p-whatsapp-banner { text-align: center; font-size: 7.5pt; font-weight: 700; text-decoration: underline; margin: 4px 0 2px 0; }
    .p-whatsapp-phone { text-align: center; font-size: 11pt; font-weight: 700; text-decoration: underline; margin-bottom: 4px; }
    table.p-req-rows { width: 100%; border-collapse: collapse; margin-top: 2px; font-size: 8.5pt; }
    table.p-req-rows th, table.p-req-rows td { border: 1px solid #000; padding: 3px 5px; text-align: center; }
    table.p-req-rows td { height: 0.54cm; }
  `;

  function openDocumentPreview(docTitle, sheetsHtml, allowPrint = true) {
    const safeTitle = escapeHtml(docTitle);
    const printBtnHtml = allowPrint
      ? '<button type="button" class="tb-btn tb-btn-print" onclick="window.print()">Imprimir (Ctrl+P)</button>'
      : '<span style="background:#92400e;padding:4px 10px;border-radius:4px;font-size:11.5px;">Impresion bloqueada (Marque ENTREGADO para imprimir)</span>';

    const fullHtml = [
      '<!DOCTYPE html><html lang="es-MX"><head><meta charset="UTF-8">',
      '<title>' + safeTitle + '</title>',
      '<style>' + DOCUMENT_PREVIEW_CSS + '</style></head><body>',
      '<div class="preview-toolbar"><div><strong>SGOS-LOBUS</strong> &mdash; ' + safeTitle + '</div>',
      '<div class="toolbar-actions">' + printBtnHtml + '<button type="button" class="tb-btn tb-btn-close" onclick="window.close()">Cerrar Pestana</button></div></div>',
      '<div id="printContainer">' + sheetsHtml + '</div></body></html>'
    ].join('');

    const blob = new Blob([fullHtml], { type: 'text/html;charset=utf-8' });
    const blobUrl = URL.createObjectURL(blob);

    const link = document.createElement('a');
    link.href = blobUrl;
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);

    setTimeout(() => URL.revokeObjectURL(blobUrl), 5000);
  }

  function buildOdePrintHtml(order, branch) {
    const d = order.ode;
    const reqRows = Array.from({ length: 10 })
      .map(function () { return '<tr><td></td><td></td><td></td></tr>'; })
      .join('');

    return [
      '<div class="print-sheet">',
      '<div class="p-title-main">' + escapeHtml(branch.header_ode) + '</div>',
      '<div class="p-subtitle">ORDEN ENTRADA SERVICIO TECNICO</div>',
      '<div class="p-folio-row">FOLIO:' + escapeHtml(d.folio) + '</div>',
      '<div class="p-sec-header">DATOS GENERALES</div>',
      '<table class="p-grid"><colgroup><col style="width:23%"><col style="width:26%"><col style="width:2%"><col style="width:23%"><col style="width:26%"></colgroup>',
      '<tr><td class="lbl">NOMBRE DEL CLIENTE:</td><td class="val">' + escapeHtml(d.nombre_cliente) + '</td><td class="gap"></td><td class="lbl">CENTRO DE SERVICIO:</td><td class="val">' + escapeHtml(branch.name) + '</td></tr>',
      '<tr><td class="lbl">NUMERO DE CONTACTO:</td><td class="val">' + escapeHtml(d.numero_contacto) + '</td><td class="gap"></td><td class="lbl">ESTATUS:</td><td class="val">' + escapeHtml(order.status) + '</td></tr>',
      '<tr><td class="lbl">FECHA DE INGRESO:</td><td class="val">' + escapeHtml(d.fecha_ingreso) + '</td><td class="gap"></td><td class="lbl">SUC. DE VENTA:</td><td class="val">' + escapeHtml(d.suc_venta) + '</td></tr>',
      '<tr><td class="lbl">FECHA DE COMPRA:</td><td class="val">' + escapeHtml(d.fecha_compra) + '</td><td class="gap"></td><td class="lbl">SERVICIO:</td><td class="val">' + escapeHtml(d.servicio) + '</td></tr>',
      '</table>',
      '<div class="p-sec-header">DATOS DEL PRODUCTO</div>',
      '<table class="p-grid"><colgroup><col style="width:23%"><col style="width:26%"><col style="width:2%"><col style="width:23%"><col style="width:26%"></colgroup>',
      '<tr><td class="lbl">MARCA:</td><td class="val">' + escapeHtml(d.marca) + '</td><td class="gap"></td><td class="lbl">DESCRIPCION:</td><td class="val">' + escapeHtml(d.descripcion) + '</td></tr>',
      '<tr><td class="lbl">DISTRIBUIDOR:</td><td class="val">' + escapeHtml(d.distribuidor) + '</td><td class="gap"></td><td class="lbl">MODELO Y TIPO:</td><td class="val">' + escapeHtml(d.modelo_tipo) + '</td></tr>',
      '<tr><td class="lbl">ESTADO FISICO:</td><td class="val">' + escapeHtml(d.estado_fisico) + '</td><td class="gap"></td><td class="lbl">SERIE:</td><td class="val">' + escapeHtml(d.serie) + '</td></tr>',
      '</table>',
      '<div class="p-sec-header">FALLA REPORTADA</div>',
      '<div class="p-falla-box">' + escapeHtml(d.falla_reportada) + '</div>',
      '<div class="p-legal-box">',
      '<p>EL PRESENTE COMPROBANTE SIRVE COMO RESPALDO DEL EQUIPO INGRESADO A CENTRO DE SERVICIO AL RECOGER SU EQUIPO DEBE PRESENTARLO O DE LO CONTRARIO CENTRO DE SERVICIO LOBUS NO SE HACE RESPONSABLE DEL MISMO.</p>',
      '<p>UNA VEZ QUE EL EQUIPO ESTE LISTO Y HABIENDO NOTIFICADO AL CLIENTE, ESTE TIENE 20 DIAS PARA LA RECOLECCION DEL MISMO EN CASO DE NO PASAR EN ESE TIEMPO EL EQUIPO PASA A AREA DE REMATES A PUBLICO EN GENERAL.</p>',
      '<p>LOS DATOS ASENTADOS EN EL PRESENTE DOCUMENTO DEBEN COINCIDIR CON LAS ESPECIFICACIONES Y DETALLES DEL EQUIPO, AL IGUAL QUE LOS DATOS PERSONALES, EN CASO DE NO SER ASI SE DEBE ACLARAR AL MOMENTO DE LA EXPEDICION DEL MISMO.</p>',
      '<p>ES OBLIGACION DEL TECNICO ESTAR EN CONSTANTE COMUNICACION CON EL CLIENTE PERO EN CASO DE NO OBTENER RESPUESTA POR NINGUN MEDIO CENTRO DE SERVICIO NO SE HACE RESPONSABLE POR EL SEGUIMIENTO DE LOS EQUIPOS.</p>',
      '</div>',
      '<table class="p-sign"><tr class="sign-space"><td></td><td></td></tr>',
      '<tr class="sign-label"><td>FIRMA DEL TECNICO<br><em>' + escapeHtml(d.tecnico) + '</em></td><td>FIRMA DE CONFORMIDAD DEL CLIENTE<br><em>' + escapeHtml(d.nombre_cliente) + '</em></td></tr></table>',
      '<div class="p-cut-line"></div>',
      '<div class="p-talon-area">',
      '<div class="p-talon-title">' + escapeHtml(branch.header_talon) + '</div>',
      '<div class="p-talon-sub">ORDEN DE SERVICIO TECNICO</div>',
      '<table class="p-grid"><colgroup><col style="width:23%"><col style="width:26%"><col style="width:2%"><col style="width:16%"><col style="width:33%"></colgroup>',
      '<tr><td class="lbl">NOMBRE DEL CLIENTE:</td><td class="val">' + escapeHtml(d.nombre_cliente) + '</td><td class="gap"></td><td class="lbl">FECHA INGRESO:</td><td class="val">' + escapeHtml(d.fecha_ingreso) + '</td></tr>',
      '<tr><td class="lbl">NO. FOLIO:</td><td class="val">' + escapeHtml(d.folio) + '</td><td class="gap"></td><td class="lbl">MODELO:</td><td class="val">' + escapeHtml(d.modelo_tipo) + '</td></tr>',
      '<tr><td class="lbl">MARCA:</td><td class="val">' + escapeHtml(d.marca) + '</td><td class="gap"></td><td class="lbl">DESCRIPCION:</td><td class="val">' + escapeHtml(d.descripcion) + '</td></tr>',
      '</table>',
      '<div class="p-whatsapp-banner">** PARA CONSULTA Y SEGUIMIENTO DEL EQUIPO PREGUNTAR VIA LLAMADAS O WHATSAPP CON EL FOLIO ASIGNADO**</div>',
      '<div class="p-whatsapp-phone">' + escapeHtml(branch.whatsapp_phone) + '</div>',
      '<div class="p-legal-box" style="margin-top:2px;">',
      '<p>EL PRESENTE COMPROBANTE SIRVE COMO RESPALDO DEL EQUIPO INGRESADO A CENTRO DE SERVICIO AL RECOGER SU EQUIPO DEBE PRESENTARLO O DE LO CONTRARIO CENTRO DE SERVICIO LOBUS NO SE HACE RESPONSABLE DEL MISMO.</p>',
      '<p>UNA VEZ QUE EL EQUIPO ESTE LISTO Y HABIENDO NOTIFICADO AL CLIENTE, ESTE TIENE 20 DIAS PARA LA RECOLECCION DEL MISMO EN CASO DE NO PASAR EN ESE TIEMPO EL EQUIPO PASA A AREA DE REMATES A PUBLICO EN GENERAL.</p>',
      '<p>LOS DATOS ASENTADOS EN EL PRESENTE DOCUMENTO DEBEN COINCIDIR CON LAS ESPECIFICACIONES Y DETALLES DEL EQUIPO, AL IGUAL QUE LOS DATOS PERSONALES, EN CASO DE NO SER ASI SE DEBE ACLARAR AL MOMENTO DE LA EXPEDICION DEL MISMO.</p>',
      '<p>ES OBLIGACION DEL TECNICO ESTAR EN CONSTANTE COMUNICACION CON EL CLIENTE PERO EN CASO DE NO OBTENER RESPUESTA POR NINGUN MEDIO CENTRO DE SERVICIO NO SE HACE RESPONSABLE POR EL SEGUIMIENTO DE LOS EQUIPOS.</p>',
      '<p>TODA REVISION (DIAGNOSTICO) DE EQUIPOS TIENE UN COSTO DE $' + escapeHtml(branch.diagnostic_fee) + ' EL CUAL SERA UNICO PAGO EN CASO DE NO REQUERIR EL SERVICIO DE REPARACION O MANTENIMIENTO, SI EL SERVICIO ES ACEPTADO ESTE SE DESCUENTA DEL PRECIO FINAL</p>',
      '</div></div></div>',
      '<div class="print-sheet">',
      '<div class="p-sec-header" style="font-size:13pt;margin-top:0;">REQUISICION DE MATERIAL</div>',
      '<table class="p-grid" style="margin-top:6px;"><colgroup><col style="width:20%"><col style="width:29%"><col style="width:2%"><col style="width:18%"><col style="width:31%"></colgroup>',
      '<tr><td class="lbl">TECNICO:</td><td class="val">' + escapeHtml(d.tecnico) + '</td><td class="gap"></td><td class="lbl">FECHA SOLICITUD:</td><td class="val"></td></tr>',
      '<tr><td class="lbl">NO. FOLIO:</td><td class="val">' + escapeHtml(d.folio) + '</td><td class="gap"></td><td class="lbl">MODELO:</td><td class="val">' + escapeHtml(d.modelo_tipo) + '</td></tr>',
      '<tr><td class="lbl">MARCA:</td><td class="val">' + escapeHtml(d.marca) + '</td><td class="gap"></td><td class="lbl">DESCRIPCION:</td><td class="val">' + escapeHtml(d.descripcion) + '</td></tr>',
      '</table>',
      '<div class="p-sec-header" style="font-size:11.5pt;margin-top:8px;">REFACCIONES</div>',
      '<table class="p-req-rows"><colgroup><col style="width:15%"><col style="width:22%"><col style="width:63%"></colgroup>',
      '<thead><tr><th>CANTIDAD</th><th>CODIGO</th><th>DESCRIPCION</th></tr></thead>',
      '<tbody>' + reqRows + '</tbody></table>',
      '<table class="p-sign" style="margin-top:10px;"><tr class="sign-space"><td></td><td></td></tr>',
      '<tr class="sign-label"><td>FIRMA SOLICITUD</td><td>FIRMA ENTREGA</td></tr></table>',
      '</div>'
    ].join('');
  }

  function printOrderODE(folio) {
    const order = State.getOrderByFolio(folio);
    if (!order) return;
    const branch = State.getActiveBranch();
    const sheetsHtml = buildOdePrintHtml(order, branch);
    openDocumentPreview('ODE ' + order.folio + ' — Vista Previa Duplex', sheetsHtml, true);
  }

  function up(str) {
    return String(str == null ? '' : str).toUpperCase();
  }

  function getDynamicBoxStyle(text) {
    const len = String(text || '').trim().length;
    const lines = String(text || '').split(/\r?\n/).length;
    if (len > 520 || lines > 8) return 'font-size:6.8pt;line-height:1.12;';
    if (len > 320 || lines > 5) return 'font-size:7.6pt;line-height:1.18;';
    return 'font-size:8.5pt;line-height:1.25;';
  }

  function buildOdsPrintHtml(order, branch) {
    const ode = order.ode || {};
    const ods = order.ods || {};
    const branchName = up((branch && branch.name) || 'CS IXCOTEL');
    const items = Array.isArray(ods.items) ? ods.items : [];

    let itemsRows = '';
    if (items.length > 0) {
      items.forEach(function (it) {
        itemsRows += `
          <tr>
            <td class="ods-cell-code">${escapeHtml(up(it.clave))}</td>
            <td class="ods-cell-desc">${escapeHtml(up(it.descripcion))}</td>
            <td class="ods-cell-qty">${escapeHtml(it.cant)}</td>
            <td class="ods-cell-money">${State.formatCurrencyMXN(it.importe)}</td>
            <td class="ods-cell-money">${State.formatCurrencyMXN(it.subtotal)}</td>
          </tr>
        `;
      });
    } else {
      itemsRows = `
        <tr>
          <td class="ods-cell-code">&nbsp;</td>
          <td class="ods-cell-desc">SIN REFACCIONES</td>
          <td class="ods-cell-qty">0</td>
          <td class="ods-cell-money">0,00 $</td>
          <td class="ods-cell-money">0,00 $</td>
        </tr>
      `;
    }

    return `
      <style>
        .ods-print-sheet {
          width: 21.59cm;
          min-height: 27.94cm;
          height: auto !important;
          overflow: visible !important;
          padding: 2.70cm 1.85cm 1.40cm 1.90cm !important;
          text-transform: uppercase;
        }
        .ods-main-title {
          text-align: center;
          font-size: 11.5pt;
          font-weight: 700;
          text-decoration: underline;
          margin-bottom: 5px;
        }
        .ods-sec-title {
          text-align: center;
          font-size: 9.5pt;
          font-weight: 700;
          text-decoration: underline;
          margin: 9px 0 3px;
        }
        .ods-tbl {
          width: 100%;
          border-collapse: collapse;
          table-layout: fixed;
        }
        .ods-tbl td {
          border: 1px solid #000;
          padding: 4.5px 6px;
          font-size: 8.3pt;
          vertical-align: middle;
          word-wrap: break-word;
        }
        .ods-lbl { font-weight: 700; width: 21%; }
        .ods-val { width: 27.5%; }
        .ods-gap { width: 3%; border-top: none !important; border-bottom: none !important; }
        .ods-box {
          border: 1px solid #000;
          padding: 6px 8px;
          min-height: 1.65cm;
          white-space: pre-line;
          word-break: break-word;
          overflow-wrap: anywhere;
          break-inside: avoid;
        }
        .ods-parts-tbl {
          width: 100%;
          border-collapse: collapse;
          margin-top: 12px;
        }
        .ods-parts-tbl thead { display: table-header-group; }
        .ods-parts-tbl tr { break-inside: avoid; }
        .ods-parts-tbl th {
          border: 1px solid #000;
          padding: 6px 6px;
          font-size: 9pt;
          font-weight: 700;
          text-align: left;
          background: #fff;
        }
        .ods-parts-tbl td {
          border: 1px solid #000;
          padding: 6px 6px;
          font-size: 8.2pt;
          vertical-align: top;
        }
        .ods-cell-code { width: 18%; }
        .ods-cell-desc { width: 47%; }
        .ods-cell-qty { width: 8%; text-align: center; }
        .ods-cell-money { width: 13.5%; white-space: nowrap; }
        .ods-total-row td {
          border: 1px solid #000;
          padding: 7px 6px;
          font-size: 9.2pt;
          font-weight: 700;
        }
        .ods-total-row td.ods-total-empty {
          border: none !important;
        }
        .ods-total-val { text-decoration: underline; }
        .ods-signatures {
          width: 100%;
          border-collapse: collapse;
          margin-top: 1.50cm;
          break-inside: avoid;
        }
        .ods-signatures td {
          width: 33.33%;
          text-align: center;
          vertical-align: top;
          padding: 0 8px;
          font-size: 7.5pt;
        }
        .ods-sig-line {
          border-top: 1px solid #000;
          padding-top: 3px;
          font-weight: 700;
        }
        .ods-sig-name {
          margin-top: 4px;
          font-size: 8.3pt;
        }
      </style>


      <div class="print-sheet ods-print-sheet">
        <div class="ods-main-title">ORDEN DE SALIDA</div>
        <div class="ods-sec-title">DATOS GENERALES</div>

        <table class="ods-tbl">
          <tr>
            <td class="ods-lbl">CENTRO DE SERVICIO:</td>
            <td class="ods-val">${escapeHtml(branchName)}</td>
            <td class="ods-gap"></td>
            <td class="ods-lbl">FECHA REPARACION:</td>
            <td class="ods-val">${escapeHtml(up(ods.fecha_reparacion))}</td>
          </tr>
          <tr>
            <td class="ods-lbl">NOMBRE CLIENTE:</td>
            <td class="ods-val">${escapeHtml(up(ode.nombre_cliente))}</td>
            <td class="ods-gap"></td>
            <td class="ods-lbl">MODELO:</td>
            <td class="ods-val">${escapeHtml(up(ode.modelo_tipo))}</td>
          </tr>
          <tr>
            <td class="ods-lbl">MARCA:</td>
            <td class="ods-val">${escapeHtml(up(ode.marca))}</td>
            <td class="ods-gap"></td>
            <td class="ods-lbl">DESCRIPCI&Oacute;N:</td>
            <td class="ods-val">${escapeHtml(up(ode.descripcion))}</td>
          </tr>
          <tr>
            <td class="ods-lbl">ESTATUS:</td>
            <td class="ods-val">${escapeHtml(up(order.status))}</td>
            <td class="ods-gap"></td>
            <td class="ods-lbl">SERVICIO:</td>
            <td class="ods-val">${escapeHtml(up(ode.servicio))}</td>
          </tr>
        </table>

        <div class="ods-sec-title">DIAGNOSTICO SERVICIO T&Eacute;CNICO</div>
        <div class="ods-box" style="${getDynamicBoxStyle(ods.diagnostico_tecnico)}">${escapeHtml(up(ods.diagnostico_tecnico))}</div>

        <div class="ods-sec-title">REPARACI&Oacute;N REALIZADA</div>
        <div class="ods-box" style="${getDynamicBoxStyle(ods.reparacion_realizada)}">${escapeHtml(up(ods.reparacion_realizada))}</div>

        <div class="ods-sec-title">OBSERVACIONES</div>
        <div class="ods-box" style="${getDynamicBoxStyle(ods.observaciones)}">${escapeHtml(up(ods.observaciones))}</div>

        <table class="ods-parts-tbl">
          <thead>
            <tr>
              <th class="ods-cell-code">CLAVE</th>
              <th class="ods-cell-desc">DESCRIPCI&Oacute;N</th>
              <th class="ods-cell-qty">CANT</th>
              <th class="ods-cell-money">IMPORTE</th>
              <th class="ods-cell-money">SUBTOTAL</th>
            </tr>
          </thead>
          <tbody>
            ${itemsRows}
            <tr class="ods-total-row">
              <td class="ods-total-empty">&nbsp;</td>
              <td class="ods-total-empty">&nbsp;</td>
              <td class="ods-total-empty">&nbsp;</td>
              <td>TOTAL</td>
              <td class="ods-total-val">${State.formatCurrencyMXN(ods.total || 0)}</td>
            </tr>

          </tbody>
        </table>

        <table class="ods-signatures">
          <tr>
            <td>
              <div class="ods-sig-line">FIRMA DEL T&Eacute;CNICO (REPARACI&Oacute;N)</div>
              <div class="ods-sig-name">${escapeHtml(up(ode.tecnico))}</div>
            </td>
            <td>
              <div class="ods-sig-line">NOMBRE Y FIRMA DE ENTREGA</div>
              <div class="ods-sig-name">&nbsp;</div>
            </td>
            <td>
              <div class="ods-sig-line">FIRMA DE CONFORMIDAD DEL CLIENTE</div>
              <div class="ods-sig-name">${escapeHtml(up(ode.nombre_cliente))}</div>
            </td>
          </tr>
        </table>
      </div>
    `;
  }

  function printOrderODS(folio) {
    const order = State.getOrderByFolio(folio);
    if (!order || !order.ods) {
      if (global.SIGOS && global.SIGOS.Utils && global.SIGOS.Utils.notify) {
        global.SIGOS.Utils.notify('LA ORDEN ' + folio + ' AUN NO TIENE ODS REGISTRADA.', true);
      }
      return false;
    }
    if (order.status !== 'ENTREGADO') {
      if (global.SIGOS && global.SIGOS.Utils && global.SIGOS.Utils.notify) {
        global.SIGOS.Utils.notify('IMPRESION OFICIAL BLOQUEADA: LA ORDEN DEBE ESTAR EN ESTATUS ENTREGADO.', true);
      }
      return false;
    }
    const branch = State.getActiveBranch();
    const html = buildOdsPrintHtml(order, branch);
    openDocumentPreview('ODS_' + order.folio, html, true);
    return true;
  }

  global.SIGOS = global.SIGOS || {};
  global.SIGOS.Documents = {
    openDocumentPreview,
    printOrderODE,
    printOrderODS
  };
})(window);