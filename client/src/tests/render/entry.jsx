import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import Button from '../../components/ui/Button';
import Card from '../../components/ui/Card';
import FormField from '../../components/ui/FormField';
import Dialog from '../../components/ui/Dialog';
import ConfirmDialog from '../../components/ui/ConfirmDialog';
import LoadingState from '../../components/ui/LoadingState';
import EmptyState from '../../components/ui/EmptyState';
import PageHeader from '../../components/ui/PageHeader';

export function renderChecks() {
  const html = (element) => renderToStaticMarkup(<MemoryRouter>{element}</MemoryRouter>);
  const checks = [];
  const check = (name, passed) => checks.push({ name, passed });
  const link = html(<Button to="/agents" disabled>Disabled navigation</Button>);
  check('disabled link has aria-disabled and leaves tab order', link.includes('aria-disabled="true"') && link.includes('tabindex="-1"'));
  const submit = html(<Button type="submit" loading>Saving</Button>);
  check('loading submit is busy and disabled', submit.includes('type="submit"') && submit.includes('aria-busy="true"') && submit.includes('disabled=""'));
  const field = html(<FormField label="Instructions" required error="Enter instructions" description="System prompt"><textarea /></FormField>);
  const controlId = field.match(/<textarea[^>]*\sid="([^"]+)"/)?.[1];
  check('field label, hint, and error use connected IDs', Boolean(controlId) && field.includes(`for="${controlId}"`) && field.includes(`id="${controlId}-error"`) && field.includes(`id="${controlId}-hint"`) && field.includes('aria-invalid="true"'));
  const modal = html(<Dialog open title="Preview" description="Template instructions" onClose={() => {}}>Content</Dialog>);
  check('dialog has labelled title and description', modal.includes('aria-labelledby=') && modal.includes('aria-describedby=') && modal.includes('Close Preview'));
  check('closed dialog is not rendered', html(<Dialog open={false} title="Closed" />) === '');
  const confirm = html(<ConfirmDialog open title="Delete?" description="Delete saved data" onConfirm={() => {}} onClose={() => {}} />);
  check('destructive dialog offers explicit cancellation and danger action', confirm.includes('Cancel') && confirm.includes('Delete permanently') && confirm.includes('bg-danger'));
  const loading = html(<LoadingState label="Loading agents" count={2} />);
  check('skeleton has one status and hidden decorative placeholders', (loading.match(/role="status"/g) || []).length === 1 && loading.includes('aria-label="Loading agents"') && loading.includes('aria-hidden="true"'));
  check('cards shrink inside responsive grids', html(<Card>Content</Card>).includes('app-card'));
  const empty = html(<EmptyState title="No agents" description="Create one"><Button to="/agents/new">Create agent</Button></EmptyState>);
  check('empty state preserves actionable recovery', empty.includes('No agents') && empty.includes('href="/agents/new"'));
  const header = html(<PageHeader title="Agents" description="Your private agents" actions={<Button>Create</Button>} />);
  check('page header has one semantic heading and responsive action layout', (header.match(/<h1/g) || []).length === 1 && header.includes('sm:flex-row'));
  return checks;
}
