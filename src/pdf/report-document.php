<?php
require_once dirname(__DIR__) . '/includes/app.php';
require_once __DIR__ . '/fpdf/fpdf.php';
function report_pdf_text($value): string { return iconv('UTF-8','windows-1252//TRANSLIT',(string)$value) ?: ''; }
function report_pdf_money($value): string { return number_format((float)$value,2,'.',','); }
class ReportPDF extends FPDF {
    public string $company='';
    public string $reportTitle='';
    public string $scope='';
    public string $generated='';
    private array $columns=[];
    private array $widths=[];
    public function Header() {
        $this->SetTextColor(0); $this->SetDrawColor(0); $this->SetLineWidth(.15);
        $this->SetFont('Courier','B',12); $this->MultiCell(0,5.5,report_pdf_text($this->company),0,'C');
        $this->SetFont('Courier','B',10); $this->MultiCell(0,5,report_pdf_text($this->reportTitle),0,'C');
        $this->SetFont('Courier','',8); $this->MultiCell(0,4.3,report_pdf_text($this->scope),0,'C');
        $this->Cell(0,4.3,report_pdf_text('Generado: '.$this->generated),0,1,'C');
        $this->Ln(3);
        if ($this->columns) $this->tableHeader();
    }
    public function Footer() {
        $this->SetY(-11); $this->SetFont('Courier','',7);
        $this->Cell(0,4,report_pdf_text('Sistema de Farmacia | Carta | Página '.$this->PageNo().'/{nb}'),0,0,'C');
    }
    private function wrapped(string $text, float $width): string {
        $characters=max(1,(int)floor(($width-2*$this->cMargin)/$this->GetStringWidth('M')));
        return wordwrap(str_replace(["\r","\t"],['',' '],report_pdf_text($text)),$characters,"\n",true);
    }
    private function cells(array $cells, array $alignments=[], bool $header=false): void {
        $this->SetFont('Courier',$header?'B':'',8);
        $texts=[];$lines=1;
        foreach(array_values($cells) as $i=>$value){$texts[$i]=$this->wrapped((string)$value,$this->widths[$i]);$lines=max($lines,substr_count($texts[$i],"\n")+1);}
        $height=$lines*4.2+2;
        if (!$header && $this->GetY()+$height>$this->GetPageHeight()-16) {$this->AddPage();$this->SetFont('Courier','',8);}
        $x=$this->GetX();$y=$this->GetY();
        foreach($texts as $i=>$text){
            $this->Rect($x,$y,$this->widths[$i],$height);
            $this->SetXY($x,$y+1);$this->MultiCell($this->widths[$i],4.2,$text,0,$alignments[$i]??'L');$x+=$this->widths[$i];
        }
        $this->SetXY($this->lMargin,$y+$height);
    }
    private function tableHeader(): void {$this->cells($this->columns,[],true);}
    public function table(array $columns,array $weights,array $rows,array $alignments=[]): void {
        $this->columns=$columns;$available=$this->GetPageWidth()-$this->lMargin-$this->rMargin;
        $this->widths=array_map(fn($weight)=>$available*$weight/array_sum($weights),$weights);
        if($this->GetY()>$this->GetPageHeight()-50)$this->AddPage();else $this->tableHeader();
        if(!$rows){$this->columns=[];$this->SetFont('Courier','',9);$this->MultiCell(0,7,report_pdf_text('No hay registros para los filtros seleccionados.'),1,'C');return;}
        foreach($rows as $row)$this->cells($row,$alignments);
    }
}
function build_report_document(string $type,array $company,array $data,array $filters): ReportPDF {
    $titles=['diario'=>'Ventas por día','productos'=>'20 productos más vendidos','vendedores'=>'Ventas por vendedor','inventario'=>'Alertas de inventario'];
    if(!isset($titles[$type]))throw new AppProblem('Reporte no válido.',400);
    $pdf=new ReportPDF('P','mm','Letter');$pdf->SetMargins(12,10,12);$pdf->SetAutoPageBreak(true,16);$pdf->AliasNbPages();
    $pdf->company=$company['nombre'];$pdf->reportTitle=$titles[$type];$pdf->generated=date('Y-m-d H:i:s');
    $pdf->scope=$type==='inventario'?'Inventario actual | Próximos vencimientos: '.$filters['days'].' días':'Período: '.$filters['from'].' al '.$filters['to'].' (ambos incluidos)';
    $pdf->SetTitle(report_pdf_text($pdf->reportTitle));$pdf->AddPage();$pdf->SetFont('Courier','',8);
    $summary=$data['summary'];
    if($type==='inventario'){
        $metrics=[['Productos',$summary['products']],['Sin stock',$summary['out_of_stock']],['Stock <= 10',$summary['low_stock']],['Vencidos',$summary['expired']],['Por vencer',$summary['expiring']],['Valor de venta del stock',report_pdf_money($summary['retail_value'])]];
    }else{
        $metrics=[['Ventas',$summary['sales']],['Importe neto',report_pdf_money($summary['revenue'])],['Ticket promedio',report_pdf_money($summary['average'])],['Unidades',$summary['units']],['Descuentos',report_pdf_money($summary['discounts'])]];
    }
    foreach($metrics as [$label,$value]){$pdf->SetFont('Courier','B',8);$pdf->Cell(58,4.8,report_pdf_text($label.':'));$pdf->SetFont('Courier','',8);$pdf->Cell(0,4.8,report_pdf_text($value),0,1);}
    $pdf->Ln(2);
    if($type==='inventario')$note='Existencias actuales. Valor a precio de venta, no costo de compra. Hasta 1.000 alertas; se excluyen productos inactivos.';
    else $note='Importes según las ventas guardadas. Unidades, productos y descuentos según sus líneas de detalle.';
    $pdf->MultiCell(0,4.2,report_pdf_text($note),0,'L');
    if($type!=='inventario'&&(int)$summary['incomplete_sales'])$pdf->MultiCell(0,4.2,report_pdf_text('Aviso: '.$summary['incomplete_sales'].' venta(s) histórica(s) sin detalle. Su importe está incluido, pero no es posible reconstruir sus unidades, productos ni descuentos.'),0,'L');
    $pdf->Ln(3);$rows=[];
    if($type==='diario'){
        foreach($data['daily'] as $row)$rows[]=[$row['day'],$row['sales'],report_pdf_money($row['revenue'])];
        $pdf->table(['Fecha','Ventas','Importe neto'],[60,40,92],$rows,['L','R','R']);
    }elseif($type==='productos'){
        foreach($data['products'] as $row)$rows[]=[$row['codigo'],$row['descripcion'],$row['units'],report_pdf_money($row['discounts']),report_pdf_money($row['revenue'])];
        $pdf->table(['Código','Producto','Unidades','Descuentos','Importe neto'],[25,72,23,34,38],$rows,['L','L','R','R','R']);
    }elseif($type==='vendedores'){
        foreach($data['sellers'] as $row)$rows[]=[$row['nombre'],$row['sales'],report_pdf_money($row['revenue']),report_pdf_money($row['average'])];
        $pdf->table(['Vendedor','Ventas','Importe neto','Ticket promedio'],[80,28,42,42],$rows,['L','R','R','R']);
    }else{
        foreach($data['items'] as $row)$rows[]=[$row['codigo'],$row['descripcion'],$row['existencia'],report_pdf_money($row['precio']),$row['vencimiento']==='0000-00-00'?'Sin fecha':$row['vencimiento'],$row['laboratorio']??'',$row['alert']];
        $pdf->table(['Código','Producto','Stock','Precio','Vencimiento','Laboratorio','Alerta'],[22,47,15,22,24,30,32],$rows,['L','L','R','R','L','L','L']);
    }
    return $pdf;
}
