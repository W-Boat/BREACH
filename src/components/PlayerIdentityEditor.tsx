import { Upload } from 'lucide-react';
import { useRef, useState } from 'react';
import { cropSquareImage } from '../game/services/ImageUpload';
import { PlayerAvatar, type PlayerAvatarProps } from './PlayerAvatar';

interface PlayerIdentityEditorProps {
  nickname: string;
  avatarImage: string | null;
  ballAvatar: Omit<PlayerAvatarProps, 'className'>;
  onSave: (nickname: string, avatarImage: string | null) => void;
}

export function PlayerIdentityEditor({ nickname, avatarImage, ballAvatar, onSave }: PlayerIdentityEditorProps) {
  const fileInput = useRef<HTMLInputElement>(null);
  const [draftName, setDraftName] = useState(nickname);
  const [draftAvatar, setDraftAvatar] = useState(avatarImage);
  const [uploading, setUploading] = useState(false);
  const [imageError, setImageError] = useState(false);
  const trimmedName = draftName.trim();
  const changed = trimmedName !== nickname || draftAvatar !== avatarImage;

  return (
    <form className="space-y-4" onSubmit={(event) => {
      event.preventDefault();
      if (changed && trimmedName && !uploading) onSave(trimmedName, draftAvatar);
    }}>
      <div className="flex flex-wrap items-center gap-3 rounded-xl border border-[var(--hairline)] bg-[var(--surface-subtle)] p-3">
        <PlayerAvatar {...ballAvatar} image={draftAvatar ?? ballAvatar.image} className="size-16" />
        <div className="flex flex-wrap gap-2">
          <input ref={fileInput} type="file" accept="image/*" aria-label="头像图片" className="hidden"
            onChange={async (event) => {
              const file = event.currentTarget.files?.[0];
              event.currentTarget.value = '';
              if (!file) return;
              setUploading(true);
              setImageError(false);
              try {
                setDraftAvatar(await cropSquareImage(file));
              } catch {
                setImageError(true);
              } finally {
                setUploading(false);
              }
            }} />
          <button type="button" disabled={uploading} onClick={() => fileInput.current?.click()}
            className="arcade-key inline-flex min-h-9 cursor-pointer items-center gap-1.5 border-[var(--hairline)] bg-[var(--surface)] px-2.5 text-xs font-bold disabled:opacity-45">
            <Upload size={15} aria-hidden="true" />
            {uploading ? '读取图片中…' : draftAvatar ? '更换头像' : '上传头像'}
          </button>
          {draftAvatar && (
            <button type="button" disabled={uploading} onClick={() => {
              setDraftAvatar(null);
              setImageError(false);
            }} className="min-h-9 cursor-pointer px-1 text-xs font-bold underline-offset-4 hover:underline disabled:opacity-45">
              使用球体头像
            </button>
          )}
        </div>
      </div>
      {imageError && <p role="alert" className="text-xs font-semibold">无法读取这张图片，请换一张。</p>}
      <label className="grid gap-1.5 text-xs font-bold">
        昵称
        <input type="text" required maxLength={12} value={draftName} autoComplete="nickname"
          onChange={(event) => setDraftName(event.target.value)}
          className="min-h-10 w-full rounded-lg border border-[var(--hairline)] bg-[var(--surface)] px-3 text-sm font-semibold" />
      </label>
      <button type="submit" disabled={!changed || !trimmedName || uploading}
        className="min-h-10 w-full cursor-pointer rounded-lg bg-[var(--inv-bg)] px-3 text-xs font-black text-[var(--inv-fg)] disabled:cursor-default disabled:opacity-45">
        保存
      </button>
    </form>
  );
}
