'use client';

import { useState } from 'react';
import { Button } from './Button';
import { toast } from 'sonner';
import * as Dialog from '@radix-ui/react-dialog';

type NameFormProps = {
  initialName: string;
  memberEmail?: string;
  updateAction: (name: string) => Promise<{ error?: string; success?: boolean }>;
};

export function ProfileNameForm({ initialName, memberEmail, updateAction }: NameFormProps) {
  const [isEditing, setIsEditing] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleSave = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const name = String(new FormData(event.currentTarget).get('name') || '').trim();
    if (name.length < 2) {
      setError('Name must be at least 2 characters.');
      return;
    }
    if (name === initialName) {
      setIsEditing(false);
      return;
    }

    setLoading(true);
    setError('');
    try {
      const result = await updateAction(name);
      if (result.error) {
        setError(result.error);
        return;
      }
      toast.success('Name updated successfully!');
      setIsEditing(false);
    } catch {
      setError('Could not update the name. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <Dialog.Root open={isEditing} onOpenChange={(open) => {
      if (loading) return;
      setError('');
      setIsEditing(open);
    }}>
      {memberEmail ? (
        <Dialog.Trigger asChild>
          <Button
            variant="outline"
            size="sm"
            aria-label={`Edit name for ${initialName}`}
            className="h-7 border-2 border-brand-blue text-brand-blue text-xs hover:bg-brand-blue hover:text-brand-white"
          >
            Edit name
          </Button>
        </Dialog.Trigger>
      ) : (
        <div className="flex items-center gap-4">
          <span className="text-xl tracking-normal">{initialName}</span>
          <Dialog.Trigger className="text-brand-blue font-bold text-xs uppercase hover:underline">Edit</Dialog.Trigger>
        </div>
      )}
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 bg-brand-black/50 backdrop-blur-sm z-[60] data-[state=open]:animate-in data-[state=closed]:animate-out data-[state=closed]:fade-out-0 data-[state=open]:fade-in-0" />
        <Dialog.Content className="fixed left-[50%] top-[50%] z-[60] w-[95vw] max-w-md translate-x-[-50%] translate-y-[-50%] bg-brand-cream border-8 border-brand-black p-5 sm:p-8 shadow-[12px_12px_0_0_#FFA6C9] flex flex-col outline-none">
          <Dialog.Title className="editorial-heading text-3xl mb-2 text-brand-black">
            {memberEmail ? 'EDIT MEMBER NAME' : 'EDIT PROFILE NAME'}
          </Dialog.Title>
          <Dialog.Description className="text-sm font-bold mb-6 opacity-70 break-all">
            {memberEmail || 'Enter your new name below.'}
          </Dialog.Description>
          <form onSubmit={handleSave}>
            <label className="block font-bold uppercase tracking-widest text-xs">
              Full name
              <input
                name="name"
                type="text"
                defaultValue={initialName}
                disabled={loading}
                onChange={() => setError('')}
                className="mt-2 border-4 border-brand-black px-4 py-3 tracking-normal font-bold text-lg outline-none w-full shadow-[4px_4px_0_0_#111111] focus:shadow-[4px_4px_0_0_#0038FF] transition-all bg-brand-white"
              />
            </label>
            {error && <p role="alert" className="mt-3 text-sm font-bold text-red-700">{error}</p>}
            <div className="mt-8 flex flex-wrap justify-end gap-2 sm:gap-4">
              <Dialog.Close asChild>
                <Button type="button" variant="ghost" className="px-3 sm:px-6" disabled={loading}>Cancel</Button>
              </Dialog.Close>
              <Button type="submit" className="px-3 sm:px-6 shadow-[4px_4px_0_0_#111111]" disabled={loading}>
                {loading ? 'Saving...' : 'Save name'}
              </Button>
            </div>
          </form>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
