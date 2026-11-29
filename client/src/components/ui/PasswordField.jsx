import { useId, useState } from 'react';
import { Eye, EyeOff } from 'lucide-react';
import IconButton from './IconButton';

export default function PasswordField({ disabled = false, label = 'Password', name = 'password', ...inputProps }) {
  const id = useId();
  const [visible, setVisible] = useState(false);
  const Icon = visible ? EyeOff : Eye;
  return <div className="text-sm font-medium">
    <label htmlFor={id} className="block">{label}</label>
    <div className="relative mt-2">
      <input {...inputProps} id={id} name={name} type={visible ? 'text' : 'password'} disabled={disabled} className="w-full rounded-lg border border-line-strong py-2 pl-3 pr-14 focus:outline-accent" />
      <IconButton label={`${visible ? 'Hide' : 'Show'} ${label.toLowerCase()}`} aria-controls={id} disabled={disabled} onClick={() => setVisible((value) => !value)} className="absolute right-0.5 top-1/2 -translate-y-1/2">
        <Icon className="h-5 w-5" aria-hidden="true" />
      </IconButton>
    </div>
  </div>;
}
