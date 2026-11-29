import { cloneElement, useId } from 'react';
export default function FormField({ label, description, error, required, children }) {
  const generated = useId();
  const id = children.props.id || generated;
  const details = [description ? `${id}-hint` : '', error ? `${id}-error` : '', children.props['aria-describedby'] || ''].filter(Boolean).join(' ') || undefined;
  return <div className="space-y-1.5"><label htmlFor={id} className="block text-sm font-semibold text-body">{label}{required && <span aria-hidden="true" className="ml-1 text-danger">*</span>}</label>
    {cloneElement(children, { id, required: required || children.props.required, 'aria-describedby': details, 'aria-invalid': error ? true : children.props['aria-invalid'] })}
    {description && <p id={`${id}-hint`} className="text-xs leading-relaxed text-muted">{description}</p>}{error && <p id={`${id}-error`} className="text-xs text-danger">{error}</p>}
  </div>;
}
