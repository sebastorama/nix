#!/usr/bin/env bash
# Run with Bash and the GNU tools from default.nix.
set -euo pipefail

cd "$(dirname "$0")"
workspace=$(mktemp -d)
trap 'rm -rf "$workspace"' EXIT
DOWNLOADS_DIR="$workspace/Downloads"
INBOX_DIR="$DOWNLOADS_DIR/doc_renamer"
PROJECT_DIR="$workspace/project"
# shellcheck source=doc-renamer.sh
source ./doc-renamer.sh

expect_wanted() {
  local description="$1" text="$2"
  if ! is_wanted_document "$text"; then
    echo "FAIL: $description (input: '$text')" >&2
    exit 1
  fi
}

expect_ignored() {
  local description="$1" text="$2"
  if is_wanted_document "$text"; then
    echo "FAIL: $description (input: '$text')" >&2
    exit 1
  fi
}

expect_ignored 'ignores addendum mentioning a transfer receipt' \
  'Aditivo da cédula rural. O comprovante de transferência serve como recibo de pagamento.'
expect_ignored 'ignores financing proposal mentioning income proof' \
  'Proposta de financiamento bancário. Beneficiário. Comprovante de renda.'
expect_ignored 'ignores contract even with complete Pix receipt fields' \
  'Contrato de compra. Comprovante de pagamento Pix. Valor R$ 150,00. Autenticação ABC.'
expect_ignored 'ignores boleto without a transaction reference' \
  'Boleto de cobrança. Valor R$ 150,00. Guarde o comprovante de pagamento.'
expect_ignored 'ignores Pix receipt missing a transaction reference' \
  'Comprovante de pagamento Pix. Valor R$ 150,00.'
expect_ignored 'ignores TED receipt missing an amount' \
  'Comprovante de transferência TED. Autenticação ABC.'
expect_ignored 'ignores scheduled payment mentioning a future receipt' \
  'Pagamento agendado. Valor R$ 150,00. O comprovante da transação estará disponível amanhã.'
expect_ignored 'ignores purchase-order settlement missing a slaughter date' \
  'Acerto do pedido de compra. Peso kg. Valor R$ 150,00.'
expect_ignored 'ignores slaughter tally mention missing weight' \
  'Enviar o romaneio de abate após a entrega.'
expect_ignored 'ignores empty text' \
  ''

expect_wanted 'accepts Pix transfer receipt with amount and authentication' \
  'Comprovante de transferência Pix. Valor: R$ 1.234,56. Autenticação ABC.'
expect_wanted 'accepts uppercase Pix receipt with ID/Transação reference' \
  'COMPROVANTE DE PAGAMENTO PIX Dados da transação ID/Transação: XYZ Valor: R$ 20,00'
expect_wanted 'accepts payment receipt with ID da transação reference' \
  'Nu Comprovante de pagamento Valor R$ 50,00 ID da transação ABC'
expect_wanted 'accepts unaccented printed TED receipt with print instructions' \
  'Imprima esse comprovante. Transferencia interbancaria TED Valor: 500,00 Autenticacao ABC'
expect_wanted 'accepts cattle purchase settlement with weight' \
  'Acerto de compra de gado. Peso líquido. Total Qtde.'
expect_wanted 'accepts slaughter summary with weight' \
  'Resumo de abate. Cabeça Peso Valor. Total animais.'
expect_wanted 'accepts purchase-order settlement with weight and slaughter date' \
  'Acerto do pedido de compra. Data de abate. Resumo da pesagem. Peso kg.'

# Triage moves a wanted receipt to the inbox and records it, while leaving an ignored PDF in Downloads without a history entry.
mkdir -p "$INBOX_DIR" "$LOG_DIR"
init_history
touch "$SEEN_FILE"
invoice="$DOWNLOADS_DIR/nota.pdf"
receipt="$DOWNLOADS_DIR/pix.pdf"
printf '%s\n' 'Nota fiscal eletrônica' > "$invoice"
printf '%s\n' 'Comprovante de pagamento Pix Valor R$ 30,00 Autenticação XYZ' > "$receipt"
document_text() { cat "$1"; }
triage_downloads
[[ -f "$invoice" ]]
[[ -f "$INBOX_DIR/pix.pdf" ]]
[[ ! -f "$receipt" ]]
is_seen "$(seen_key "$invoice")"
grep -qF "$receipt → $INBOX_DIR/pix.pdf" "$MOVE_HISTORY_FILE"
if grep -qF "$invoice" "$MOVE_HISTORY_FILE"; then exit 1; fi

# Processing the inbox handles a manually dropped PDF, tracks an archived original by inode across a collision suffix, and marks moves outside processed/ as unconfirmed.
mv "$invoice" "$INBOX_DIR/"
processed_dir="$INBOX_DIR/processed/2026-12-15"
archived_receipt="$processed_dir/pix (1).pdf"
mkdir -p "$processed_dir"
touch "$processed_dir/pix.pdf"
run_claude() {
  mv "$INBOX_DIR/pix.pdf" "$archived_receipt"
  mv "$INBOX_DIR/nota.pdf" "$PROJECT_DIR/nota.pdf"
}
notify_result() { :; }
process_inbox
[[ -f "$PROJECT_DIR/nota.pdf" ]]
[[ -f "$archived_receipt" ]]
grep -qF "$INBOX_DIR/pix.pdf → $archived_receipt" "$MOVE_HISTORY_FILE"
grep -qF "$INBOX_DIR/nota.pdf → Destino não confirmado" "$MOVE_HISTORY_FILE"

# Triage leaves a restored copy in Downloads even under a new Finder name, while moving a new PDF that reuses the original name.
restored_receipt="$DOWNLOADS_DIR/pix (2).pdf"
cp "$archived_receipt" "$restored_receipt"
printf '%s\n' 'Comprovante de pagamento Pix Valor R$ 50,00 Autenticação ABC' > "$receipt"
triage_downloads
[[ ! -f "$receipt" ]]
[[ -f "$INBOX_DIR/pix.pdf" ]]
cmp "$restored_receipt" "$archived_receipt"
is_seen "$(seen_key "$restored_receipt")"

# An unprocessed inbox PDF moves to failed/ and records its actual destination, including any collision suffix.
mkdir -p "$FAILED_DIR"
touch "$FAILED_DIR/pix.pdf"
run_claude() { :; }
process_inbox
failed_receipt="$FAILED_DIR/pix (1).pdf"
[[ -f "$failed_receipt" ]]
grep -qF "$INBOX_DIR/pix.pdf → $failed_receipt" "$MOVE_HISTORY_FILE"

# Converting a wanted image archives the original under originals/YYYY-MM-DD/ and records the move in history.
image="$DOWNLOADS_DIR/foto.jpg"
printf '%s\n' 'Comprovante de pagamento Pix Valor R$ 42,00 Autenticação DEF' > "$image"
tesseract() { cp "$1" "$2.pdf"; }
triage_downloads
archived_image="$ORIGINALS_DIR/$(date +%Y-%m-%d)/foto.jpg"
[[ -f "$archived_image" ]]
grep -qF "$image → $archived_image" "$MOVE_HISTORY_FILE"

# Deleting old logs spares an aged history file, and re-running init_history preserves existing entries.
old_log="$LOG_DIR/watch-2026-01-01.log"
touch -d '40 days ago' "$old_log" "$MOVE_HISTORY_FILE"
delete_old_logs
[[ ! -f "$old_log" ]]
init_history
grep -qF "$receipt → $INBOX_DIR/pix.pdf" "$MOVE_HISTORY_FILE"
echo 'All doc-renamer checks passed.'
