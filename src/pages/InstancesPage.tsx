import { useState, useEffect } from 'react';
import { Play, Edit, Trash2, Plus, FolderOpen, Layers, Check, Loader2 } from 'lucide-react';
import { Button } from '../components/Button';
import { Card } from '../components/Card';
import { Modal, ConfirmDialog } from '../components/Modal';
import { Input } from '../components/Input';
import { Dropdown } from '../components/Dropdown';
import { useAuth } from '../hooks/useAuth';
import { useLaunch } from '../hooks/useLaunch';
import { useToast } from '../components/Toast';
import { useI18n } from '../i18n';
import { SUPPORTED_VERSIONS, getVersionColor, formatPlayTime, formatDate } from '../utils/versions';
import { Instance } from '../types';
import { cn } from '../utils/cn';

export function InstancesPage() {
  const { instances, addInstance, updateInstance, removeInstance, activeProfile, settings } = useAuth();
  const { launch, gameRunning, isLaunching } = useLaunch();
  const { toast } = useToast();
  const { t, language } = useI18n();

  const [showCreate, setShowCreate] = useState(false);
  const [newName, setNewName] = useState('');
  const [newVersion, setNewVersion] = useState(SUPPORTED_VERSIONS[1].id);
  const [newDir, setNewDir] = useState('');
  const [deleteTarget, setDeleteTarget] = useState<Instance | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState('');
  const [launchingId, setLaunchingId] = useState<string | null>(null);
  const [defaultDir, setDefaultDir] = useState('');

  useEffect(() => {
    window.electronAPI?.getDefaultGameDir().then(setDefaultDir).catch(() => {});
  }, []);

  useEffect(() => {
    if (!gameRunning && !isLaunching) setLaunchingId(null);
  }, [gameRunning, isLaunching]);

  const handleCreate = () => {
    if (!newName.trim()) return;
    const instance: Instance = {
      id: `inst-${Date.now().toString(36)}`,
      name: newName.trim(),
      version: newVersion,
      gameDir: newDir.trim(),
      createdAt: Date.now(),
      playTime: 0,
    };
    addInstance(instance);
    toast(t('instances.created'), 'success');
    setShowCreate(false);
    setNewName('');
    setNewDir('');
  };

  const handlePlay = async (instance: Instance) => {
    if (!activeProfile) {
      toast(t('instances.needAccount'), 'error');
      return;
    }
    setLaunchingId(instance.id);
    const result = await launch({ version: instance.version, instance });
    if (!result.success) {
      setLaunchingId(null);
      toast(`${t('play.launchFailed')}: ${result.error}`, 'error');
    }
  };

  const handleOpenFolder = async (instance: Instance) => {
    if (!window.electronAPI) return;
    const root = settings.gameDir || defaultDir;
    const dir = instance.gameDir || `${root}/instances/${instance.id}`;
    const err = await window.electronAPI.openPath(dir);
    if (err) toast(err, 'error');
  };

  const startRename = (instance: Instance) => {
    setEditingId(instance.id);
    setEditName(instance.name);
  };

  const saveRename = () => {
    if (editingId && editName.trim()) {
      updateInstance(editingId, { name: editName.trim() });
    }
    setEditingId(null);
  };

  const handleDelete = () => {
    if (!deleteTarget) return;
    removeInstance(deleteTarget.id);
    toast(t('instances.deleted'), 'success');
    setDeleteTarget(null);
  };

  const busy = gameRunning || isLaunching;

  return (
    <div className="p-6 md:p-8 animate-fade-in">
      <div className="max-w-5xl mx-auto space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h1 className="text-3xl font-bold text-white">{t('instances.title')}</h1>
            <p className="text-[#a0a0b0] mt-1">{t('instances.subtitle')}</p>
          </div>
          <Button onClick={() => setShowCreate(true)}>
            <Plus className="w-4 h-4 mr-1.5" />
            {t('instances.new')}
          </Button>
        </div>

        {instances.length === 0 ? (
          <Card variant="glass" className="text-center py-16">
            <div className="w-20 h-20 rounded-2xl bg-[#0f3460] flex items-center justify-center mx-auto mb-4">
              <Layers className="w-10 h-10 text-[#6b6b80]" />
            </div>
            <h3 className="text-lg font-medium text-white mb-1">{t('instances.empty')}</h3>
            <p className="text-[#a0a0b0] mb-6">{t('instances.emptyHint')}</p>
            <Button onClick={() => setShowCreate(true)}>
              <Plus className="w-4 h-4 mr-1.5" />
              {t('instances.create')}
            </Button>
          </Card>
        ) : (
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            {instances.map((instance) => (
              <Card key={instance.id} hover variant="glass" className="flex flex-col">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex-1 min-w-0">
                    {editingId === instance.id ? (
                      <div className="flex items-center gap-1.5">
                        <Input
                          value={editName}
                          onChange={(e) => setEditName(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') saveRename();
                            if (e.key === 'Escape') setEditingId(null);
                          }}
                          autoFocus
                          className="py-1.5 text-sm"
                        />
                        <Button variant="ghost" size="sm" onClick={saveRename}>
                          <Check className="w-4 h-4 text-[#4ade80]" />
                        </Button>
                      </div>
                    ) : (
                      <h3 className="font-semibold text-white truncate">{instance.name}</h3>
                    )}
                    <div className="flex items-center gap-2 mt-2 flex-wrap">
                      <span className={cn('text-sm font-bold', getVersionColor(instance.version))}>{instance.version}</span>
                      <span className="text-xs px-2 py-0.5 rounded-md bg-[#1a1a2e] border border-[#2a2a4a] text-[#a0a0b0]">
                        {instance.playTime > 0 ? t('instances.playTime', { time: formatPlayTime(instance.playTime) }) : t('instances.notPlayed')}
                      </span>
                    </div>
                    {instance.lastPlayed && (
                      <p className="text-xs text-[#6b6b80] mt-1.5">
                        {t('instances.lastPlayed', { date: formatDate(new Date(instance.lastPlayed).toISOString(), language) })}
                      </p>
                    )}
                  </div>
                  {editingId !== instance.id && (
                    <div className="flex items-center gap-0.5 shrink-0">
                      <Button variant="ghost" size="sm" onClick={() => startRename(instance)} title={t('instances.rename')}>
                        <Edit className="w-4 h-4" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="sm"
                        className="text-[#f87171] hover:text-[#f87171] hover:bg-red-500/10"
                        onClick={() => setDeleteTarget(instance)}
                        title={t('instances.delete')}
                      >
                        <Trash2 className="w-4 h-4" />
                      </Button>
                    </div>
                  )}
                </div>

                <div className="mt-4 pt-2 flex gap-2 mt-auto">
                  <Button
                    size="sm"
                    className="flex-1"
                    onClick={() => handlePlay(instance)}
                    disabled={busy}
                    loading={launchingId === instance.id && isLaunching}
                  >
                    {launchingId === instance.id && isLaunching ? (
                      <Loader2 className="w-4 h-4 mr-1 animate-spin" />
                    ) : (
                      <Play className="w-4 h-4 mr-1" />
                    )}
                    {t('instances.play')}
                  </Button>
                  <Button variant="ghost" size="sm" onClick={() => handleOpenFolder(instance)} title={t('instances.openFolder')}>
                    <FolderOpen className="w-4 h-4" />
                  </Button>
                </div>
              </Card>
            ))}
          </div>
        )}
      </div>

      {/* Create modal */}
      <Modal isOpen={showCreate} onClose={() => setShowCreate(false)} title={t('instances.createTitle')} size="md">
        <div className="space-y-4">
          <Input
            label={t('instances.name')}
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            placeholder={t('instances.namePlaceholder')}
            autoFocus
            maxLength={40}
          />
          <div>
            <label className="block text-sm font-medium text-[#a0a0b0] mb-1.5">{t('instances.version')}</label>
            <Dropdown
              options={SUPPORTED_VERSIONS.map((v) => ({ value: v.id, label: v.name }))}
              value={newVersion}
              onChange={setNewVersion}
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-[#a0a0b0] mb-1.5">{t('instances.gameDir')}</label>
            <div className="flex gap-2">
              <Input
                value={newDir}
                onChange={(e) => setNewDir(e.target.value)}
                placeholder={t('common.default')}
                helperText={t('instances.gameDirHint')}
              />
              <Button
                variant="secondary"
                className="shrink-0 self-start"
                onClick={() => window.electronAPI?.selectGameDir().then((dir) => dir && setNewDir(dir))}
              >
                <FolderOpen className="w-4 h-4" />
              </Button>
            </div>
          </div>
          <div className="flex justify-end gap-3 pt-2">
            <Button variant="secondary" onClick={() => setShowCreate(false)}>
              {t('common.cancel')}
            </Button>
            <Button onClick={handleCreate} disabled={!newName.trim()}>
              {t('instances.create')}
            </Button>
          </div>
        </div>
      </Modal>

      {/* Delete confirm */}
      <ConfirmDialog
        isOpen={!!deleteTarget}
        onClose={() => setDeleteTarget(null)}
        onConfirm={handleDelete}
        title={t('instances.confirmDelete', { name: deleteTarget?.name ?? '' })}
        message={t('instances.confirmDeleteHint')}
        confirmText={t('common.delete')}
        cancelText={t('common.cancel')}
        variant="danger"
      />
    </div>
  );
}