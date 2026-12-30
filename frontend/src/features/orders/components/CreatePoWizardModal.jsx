import { ArrowLeft, ArrowRight, CheckCircle, WarningCircle, X } from '@phosphor-icons/react';
import { Modal } from '../../../components/ui/Modal.jsx';
import { Button } from '../../../components/ui/Button.jsx';
import { Stepper } from '../../../components/ui/Stepper.jsx';
import { PO_WIZARD_STEPS } from '../orderConstants.js';
import { StepPoIdentity } from './StepPoIdentity.jsx';
import { StepPoClient } from './StepPoClient.jsx';
import { StepPoUnits } from './StepPoUnits.jsx';
import { StepPoReview } from './StepPoReview.jsx';

const focusError = element => element?.focus();

export function CreatePoWizardModal({
  open,
  onClose,
  poWizardStep,
  setPoWizardStep,
  createForm,
  setCreateForm,
  clientMode,
  setClientMode,
  clients,
  clientObjects,
  clientLocations = [],
  clientContacts = [],
  categories,
  newUnitRow,
  setNewUnitRow,
  handleClientChange,
  toggleObjectSelection,
  handleAddInlineUnit,
  removeInlineUnit,
  handleOpenCsvImport,
  handleWizardNext,
  handleCreateOrder,
  submitting,
  error,
  setError
}) {
  const totalSteps = PO_WIZARD_STEPS.length;

  const modalFooter = (
    <div className="flex items-center justify-between gap-3 w-full">
      {poWizardStep > 1 ? (
        <Button
          type="button"
          variant="secondary"
          size="md"
          disabled={submitting}
          icon={ArrowLeft}
          onClick={() => {
            setError('');
            setPoWizardStep((prev) => prev - 1);
          }}
        >
          Kembali
        </Button>
      ) : (
        <Button
          type="button"
          variant="secondary"
          size="md"
          disabled={submitting}
          onClick={onClose}
        >
          Batal
        </Button>
      )}

      {poWizardStep < totalSteps ? (
        <Button
          type="button"
          variant="primary"
          size="md"
          icon={ArrowRight}
          onClick={handleWizardNext}
        >
          Lanjut
        </Button>
      ) : (
        <Button
          type="button"
          variant="primary"
          size="md"
          icon={CheckCircle}
          disabled={submitting}
          loading={submitting}
          onClick={handleCreateOrder}
        >
          {submitting ? 'Menyimpan...' : 'Simpan Booking'}
        </Button>
      )}
    </div>
  );

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Buat Booking"
      subtitle={`Langkah ${poWizardStep} dari ${totalSteps}: ${PO_WIZARD_STEPS[poWizardStep - 1]}`}
      maxWidth="max-w-4xl"
      size="xl"
      closeOnEscape={!submitting}
      closeOnBackdrop={false}
      fullScreenMobile
      footer={modalFooter}
    >
      <div className="space-y-5 text-slate-800 dark:text-slate-200 pb-2">
        <Stepper
          steps={PO_WIZARD_STEPS}
          currentStep={poWizardStep}
          ariaLabel="Langkah pembuatan Booking"
        />

        {error && (
          <div
            role="alert"
            tabIndex={-1}
            ref={focusError}
            className="flex items-start justify-between gap-3 rounded-xl border border-rose-500/25 bg-rose-50/90 dark:bg-rose-950/30 px-3.5 py-2.5 text-xs text-rose-800 dark:text-rose-200"
          >
            <div className="flex items-start gap-2 min-w-0">
              <WarningCircle size={16} weight="fill" className="text-[#C81E1E] dark:text-rose-400 shrink-0 mt-0.5" />
              <span className="font-medium leading-relaxed">{error}</span>
            </div>
            <button
              type="button"
              onClick={() => setError('')}
              aria-label="Tutup peringatan"
              className="p-0.5 rounded-md text-rose-600/80 hover:text-rose-900 dark:text-rose-300 dark:hover:text-white cursor-pointer shrink-0"
            >
              <X size={14} weight="bold" />
            </button>
          </div>
        )}

        <div key={`po-step-${poWizardStep}`} className="animate-section-in">
          {poWizardStep === 1 && (
            <StepPoIdentity
              createForm={createForm}
              setCreateForm={setCreateForm}
            />
          )}

          {poWizardStep === 2 && (
            <StepPoClient
              createForm={createForm}
              setCreateForm={setCreateForm}
              clientMode={clientMode}
              setClientMode={setClientMode}
              clients={clients}
              clientLocations={clientLocations}
              clientContacts={clientContacts}
              handleClientChange={handleClientChange}
              setError={setError}
            />
          )}

          {poWizardStep === 3 && (
            <StepPoUnits
              clientMode={clientMode}
              createForm={createForm}
              setCreateForm={setCreateForm}
              clientObjects={clientObjects}
              toggleObjectSelection={toggleObjectSelection}
              newUnitRow={newUnitRow}
              setNewUnitRow={setNewUnitRow}
              categories={categories}
              handleAddInlineUnit={handleAddInlineUnit}
              removeInlineUnit={removeInlineUnit}
              handleOpenCsvImport={handleOpenCsvImport}
            />
          )}

          {poWizardStep === 4 && (
            <StepPoReview
              clientObjects={clientObjects}
              createForm={createForm}
              setCreateForm={setCreateForm}
              clientMode={clientMode}
              clients={clients}
            />
          )}
        </div>
      </div>
    </Modal>
  );
}
