<?php
require_once dirname(__DIR__) . '/includes/app.php';
require_once __DIR__ . '/fpdf/fpdf.php';
function receipt_text($value): string { return iconv('UTF-8', 'windows-1252//TRANSLIT', (string) $value) ?: ''; }
class ReceiptPDF extends FPDF {
    public function LabelValue(string $label, $value): void {
        $this->SetFont('Courier','B',8); $this->Write(4,receipt_text($label.': '));
        $this->SetFont('Courier','',8); $this->Write(4,receipt_text($value)); $this->Ln(4);
    }
    public function KeepProduct(string $description, bool $hasDiscount): void {
        $characters=max(1,(int)floor((70-2*$this->cMargin)/$this->GetStringWidth('M')));
        $lines=substr_count(wordwrap(receipt_text($description),$characters,"\n",true),"\n")+1;
        if ($this->GetY()+$lines*4+($hasDiscount?10:6)+2>205) $this->AddPage();
    }
    public function Footer() {
        $this->SetY(-10); $this->SetFont('Courier', '', 7); $this->SetTextColor(0,0,0);
        $this->Cell(0, 4, receipt_text('Comprobante de venta - Página ' . $this->PageNo() . '/{nb}'), 0, 0, 'C');
    }
}
function build_receipt(array $company, array $sale, array $items): ReceiptPDF {
    $id = (int) $sale['id'];
$pdf = new ReceiptPDF('P', 'mm', [80, 220]);
$pdf->SetMargins(5, 7, 5); $pdf->SetAutoPageBreak(true, 15); $pdf->AliasNbPages(); $pdf->AddPage();
$pdf->SetTextColor(0,0,0); $pdf->SetDrawColor(0,0,0); $pdf->SetFillColor(255,255,255);
$pdf->SetTitle(receipt_text('Comprobante de venta ' . $id));
$pdf->SetFont('Courier', 'B', 11); $pdf->MultiCell(70, 5, receipt_text($company['nombre']), 0, 'C');
$pdf->SetFont('Courier', '', 8);
foreach ([$company['direccion'], 'Tel. ' . $company['telefono'], $company['email']] as $line) $pdf->MultiCell(70, 3.7, receipt_text($line), 0, 'C');
$pdf->Ln(3); $pdf->SetFont('Courier', 'B', 9); $pdf->Cell(70, 5, 'VENTA #' . $id, 0, 1, 'C');
foreach ([['FECHA',$sale['fecha']],['CLIENTE',$sale['cliente']],['TEL.',$sale['cliente_telefono']],['DIRECCIÓN',$sale['cliente_direccion']],['ATENDIDO POR',$sale['vendedor']]] as [$label,$value]) $pdf->LabelValue($label,$value);
$pdf->Ln(2); $pdf->SetFont('Courier', 'B', 8); $pdf->Cell(70, 6, 'DETALLE DE PRODUCTOS', 'TB', 1, 'L');
$discount = 0; $gross = 0;
if (!$items) { $pdf->SetFont('Courier', '', 8); $pdf->MultiCell(70, 4, receipt_text('Esta venta histórica no tiene detalle de productos disponible. Se conserva el total registrado.'),0,'L'); }
foreach ($items as $item) {
    $pdf->SetFont('Courier', 'B', 8); $pdf->KeepProduct($item['descripcion'],(float)$item['descuento']>0);
    $pdf->MultiCell(70, 4, receipt_text($item['descripcion']),0,'L');
    $pdf->SetFont('Courier', '', 8);
    $pdf->Cell(42, 4, receipt_text($item['cantidad'] . ' x ' . number_format((float) $item['precio'], 2)), 0, 0);
    $pdf->Cell(28, 4, number_format((float) $item['total'], 2, '.', ','), 0, 1, 'R');
    if ((float) $item['descuento'] > 0) $pdf->LabelValue('DESCUENTO',number_format((float)$item['descuento'],2));
    $pdf->Ln(2);
    $discount += app_cents($item['descuento']); $gross += app_cents($item['precio']) * (int) $item['cantidad'];
}
if ($pdf->GetY() > (isset($sale['importe_recibido']) ? 164 : 177)) $pdf->AddPage();
$pdf->Ln(2); $pdf->Line(5, $pdf->GetY(), 75, $pdf->GetY()); $pdf->Ln(3);
if ($items) foreach ([['SUBTOTAL', app_amount($gross)], ['DESCUENTOS', app_amount($discount)]] as [$label, $value]) { $pdf->SetFont('Courier','B',8); $pdf->Cell(40, 5, $label.':'); $pdf->SetFont('Courier','',8); $pdf->Cell(30, 5, number_format((float) $value, 2, '.', ','), 0, 1, 'R'); }
$pdf->SetFont('Courier', 'B', 11); $pdf->Cell(40, 7, 'TOTAL:'); $pdf->Cell(30, 7, number_format((float) $sale['total'], 2, '.', ','), 0, 1, 'R');
if (isset($sale['importe_recibido'],$sale['cambio'])) {
    foreach ([['RECIBIDO',$sale['importe_recibido']],['CAMBIO',$sale['cambio']]] as [$label,$value]) { $pdf->SetFont('Courier','B',8); $pdf->Cell(40,5,$label.':'); $pdf->SetFont('Courier','',8); $pdf->Cell(30,5,number_format((float)$value,2,'.',','),0,1,'R'); }
}
$pdf->Ln(3); $pdf->SetFont('Courier', '', 8); $pdf->MultiCell(70, 4, receipt_text('Gracias por su compra.'), 0, 'C');
    return $pdf;
}
