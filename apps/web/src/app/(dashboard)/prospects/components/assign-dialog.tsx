'use client';

import { useState } from 'react';
import { Dialog } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useAssignProspect } from '../hooks/use-prospects';

interface AssignDialogProps {
  open: boolean;
  onClose: () => void;
  prospectId: string | null;
  prospectName: string;
}

export function AssignDialog({ open, onClose, prospectId, prospectName }: AssignDialogProps) {
  const [userId, setUserId] = useState('');
  const assignMutation = useAssignProspect();

  const handleAssign = async () => {
    if (!prospectId || !userId.trim()) return;
    await assignMutation.mutateAsync({ id: prospectId, assignedToId: userId.trim() });
    setUserId('');
    onClose();
  };

  const handleClose = () => {
    setUserId('');
    onClose();
  };

  return (
    <Dialog
      open={open}
      onClose={handleClose}
      title="Assign Prospect"
      description={`Assign "${prospectName}" to a commercial user.`}
      size="sm"
      footer={
        <>
          <Button variant="outline" onClick={handleClose}>
            Cancel
          </Button>
          <Button
            onClick={handleAssign}
            disabled={!userId.trim()}
            isLoading={assignMutation.isPending}
          >
            Assign
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <Input
          label="User ID"
          placeholder="Enter user UUID to assign"
          value={userId}
          onChange={(e) => setUserId(e.target.value)}
          hint="Enter the UUID of the commercial user"
        />

        {assignMutation.isError && (
          <p className="text-sm text-[var(--color-error)]">
            Failed to assign prospect. Please check the user ID.
          </p>
        )}
      </div>
    </Dialog>
  );
}
