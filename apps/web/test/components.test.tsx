// The shared building blocks the screens rely on: Sheet, ConfirmDialog, Toast, Segmented, TextField, Button, states.
import { act, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ApiError } from '../src/api/client';
import { Button, ButtonLink } from '../src/components/Button';
import { ConfirmDialog } from '../src/components/ConfirmDialog';
import { Segmented } from '../src/components/Segmented';
import { Sheet } from '../src/components/Sheet';
import { TextArea, TextField } from '../src/components/TextField';
import { TOAST_MS, TOAST_WITH_ACTION_MS, ToastHost, toast } from '../src/components/Toast';
import { EmptyState } from '../src/components/states/EmptyState';
import { ErrorState } from '../src/components/states/ErrorState';
import { Skeleton, SkeletonGroup } from '../src/components/states/Skeleton';
import { LevelMeter } from '../src/components/words/LevelMeter';
import { S } from '../src/strings';

afterEach(() => {
  vi.useRealTimers();
  toast.dismiss();
});

describe('Sheet', () => {
  function Harness({ dirty = false, onClose = () => undefined }: { dirty?: boolean; onClose?: () => void }) {
    const [open, setOpen] = useState(false);
    return (
      <>
        <button type="button" onClick={() => setOpen(true)}>
          open
        </button>
        <Sheet
          open={open}
          title="Нові слова"
          dirty={dirty}
          onClose={() => {
            onClose();
            setOpen(false);
          }}
        >
          <input aria-label="first" data-autofocus />
          <button type="button">last</button>
        </Sheet>
      </>
    );
  }

  it('Tab skips what sits in a panel that is switched off', async () => {
    const user = userEvent.setup();
    render(
      <>
        <button type="button">behind the sheet</button>
        <Sheet open title="tabs" onClose={() => undefined}>
          <button type="button">shown</button>
          <div hidden>
            <button type="button">hidden</button>
          </div>
        </Sheet>
      </>,
    );
    const close = screen.getByRole('button', { name: S.common.close });
    const shown = screen.getByRole('button', { name: 'shown' });

    shown.focus();
    await user.tab(); // the last control that can be reached: on to the first one, not out of the sheet
    expect(document.activeElement).toBe(close);
    await user.tab({ shift: true });
    expect(document.activeElement).toBe(shown);
  });

  it('is a labelled modal dialog; focus moves in, is trapped, and returns to the opener', async () => {
    const user = userEvent.setup();
    render(<Harness />);
    expect(screen.queryByRole('dialog')).toBeNull();

    await user.click(screen.getByRole('button', { name: 'open' }));
    const dialog = screen.getByRole('dialog', { name: 'Нові слова' });
    expect(dialog.getAttribute('aria-modal')).toBe('true');
    expect(document.activeElement).toBe(screen.getByLabelText('first'));
    expect(document.body.style.overflow).toBe('hidden');

    // Tab from the last control wraps to the first (the close button), Shift+Tab goes back
    const close = within(dialog).getByRole('button', { name: S.common.close });
    within(dialog).getByRole('button', { name: 'last' }).focus();
    await user.tab();
    expect(document.activeElement).toBe(close);
    await user.tab({ shift: true });
    expect(document.activeElement).toBe(within(dialog).getByRole('button', { name: 'last' }));

    await user.click(close);
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'open' }));
    expect(document.body.style.overflow).toBe('');
  });

  it('closes on Escape and on the backdrop', async () => {
    const user = userEvent.setup();
    const onClose = vi.fn();
    render(<Harness onClose={onClose} />);

    await user.click(screen.getByRole('button', { name: 'open' }));
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(onClose).toHaveBeenCalledTimes(1);

    await user.click(screen.getByRole('button', { name: 'open' }));
    const backdrop = screen.getByRole('dialog').previousElementSibling as HTMLElement;
    await user.click(backdrop);
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(onClose).toHaveBeenCalledTimes(2);
  });

  it('with unsaved input every way of closing asks first', async () => {
    const user = userEvent.setup();
    const onClose = vi.fn();
    render(<Harness dirty onClose={onClose} />);
    await user.click(screen.getByRole('button', { name: 'open' }));
    const sheet = screen.getByRole('dialog');

    // Escape → the question; «Залишитись» keeps the sheet
    await user.keyboard('{Escape}');
    const confirm = screen.getByRole('alertdialog', { name: S.common.discardTitle });
    expect(within(confirm).getByText(S.common.discardBody)).not.toBeNull();
    expect(onClose).not.toHaveBeenCalled();
    expect(document.activeElement).toBe(within(confirm).getByRole('button', { name: S.common.keepEditing }));
    await user.click(within(confirm).getByRole('button', { name: S.common.keepEditing }));
    expect(screen.queryByRole('alertdialog')).toBeNull();
    expect(screen.getByRole('dialog')).toBe(sheet);

    // Escape on the question answers "stay", it does not close the sheet behind it
    await user.click(within(sheet).getByRole('button', { name: S.common.close }));
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('alertdialog')).toBeNull();
    expect(screen.getByRole('dialog')).toBe(sheet);
    expect(onClose).not.toHaveBeenCalled();

    // the backdrop → the question; «Закрити» discards
    await user.click(sheet.previousElementSibling as HTMLElement);
    await user.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: S.common.discard }));
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(screen.queryByRole('alertdialog')).toBeNull();
    expect(document.body.style.overflow).toBe('');
  });
});

describe('ConfirmDialog', () => {
  it('asks, and reports the answer', async () => {
    const user = userEvent.setup();
    const onConfirm = vi.fn();
    const onCancel = vi.fn();
    const view = render(
      <ConfirmDialog
        open
        title={S.card.deleteTitle}
        body={S.card.deleteBody}
        confirmLabel={S.common.remove}
        cancelLabel={S.common.cancel}
        destructive
        onConfirm={onConfirm}
        onCancel={onCancel}
      />,
    );
    const dialog = screen.getByRole('alertdialog', { name: S.card.deleteTitle });
    expect(dialog.getAttribute('aria-describedby')).toBe(screen.getByText(S.card.deleteBody).id);
    expect(document.activeElement).toBe(screen.getByRole('button', { name: S.common.cancel }));

    await user.click(screen.getByRole('button', { name: S.common.remove }));
    expect(onConfirm).toHaveBeenCalledTimes(1);
    await user.keyboard('{Escape}');
    expect(onCancel).toHaveBeenCalledTimes(1);

    view.rerender(
      <ConfirmDialog open={false} title="t" confirmLabel="y" cancelLabel="n" onConfirm={onConfirm} onCancel={onCancel} />,
    );
    expect(screen.queryByRole('alertdialog')).toBeNull();
  });

  it('shows a busy confirm button while the request is in flight', () => {
    render(<ConfirmDialog open busy title="t" confirmLabel="yes" cancelLabel="no" onConfirm={() => undefined} onCancel={() => undefined} />);
    const confirm = screen.getByRole('button', { name: 'yes' }) as HTMLButtonElement;
    expect(confirm.disabled).toBe(true);
    expect(confirm.getAttribute('aria-busy')).toBe('true');
  });
});

describe('Toast', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  it('shows one toast at a time for 4 s, as a status', () => {
    render(<ToastHost />);
    expect(screen.queryByRole('status')).toBeNull();

    act(() => toast.show('one'));
    act(() => toast.show('two'));
    expect(screen.getAllByRole('status')).toHaveLength(1);
    expect(screen.getByRole('status').textContent).toBe('two');

    act(() => {
      vi.advanceTimersByTime(TOAST_MS - 1);
    });
    expect(screen.queryByRole('status')).not.toBeNull();
    act(() => {
      vi.advanceTimersByTime(1);
    });
    expect(screen.queryByRole('status')).toBeNull();
  });

  it('announces an error as an alert', () => {
    render(<ToastHost />);
    act(() => toast.error(S.errors.network));
    expect(screen.getByRole('alert').textContent).toBe(S.errors.network);
    expect(screen.queryByRole('status')).toBeNull();
  });

  it('a toast with an action stays 8 s; the action runs once and closes it', () => {
    const run = vi.fn();
    render(<ToastHost />);
    act(() => toast.show(S.add.addedOne('der Hund', 'собака'), { action: { label: S.words.undo, run } }));

    act(() => {
      vi.advanceTimersByTime(TOAST_MS + 1);
    });
    expect(screen.getByRole('status').textContent).toContain('der Hund');
    act(() => screen.getByRole('button', { name: S.words.undo }).click());
    expect(run).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('status')).toBeNull();

    act(() => toast.show('again', { action: { label: S.words.undo, run } }));
    act(() => {
      vi.advanceTimersByTime(TOAST_WITH_ACTION_MS);
    });
    expect(screen.queryByRole('status')).toBeNull();
    expect(run).toHaveBeenCalledTimes(1);
  });

  it('keeps clear of an open sheet or dialog: it moves to the top while one is open, and back afterwards', () => {
    const lifted = (): string | null | undefined => screen.getByRole('status').parentElement?.getAttribute('data-lifted');
    function Layers({ sheet, dialog }: { sheet: boolean; dialog: boolean }) {
      return (
        <>
          <ToastHost />
          <Sheet open={sheet} title="sheet" onClose={() => undefined}>
            <button type="button">in the sheet</button>
          </Sheet>
          <ConfirmDialog open={dialog} title="dialog" confirmLabel="yes" cancelLabel="no" onConfirm={() => undefined} onCancel={() => undefined} />
        </>
      );
    }
    const view = render(<Layers sheet={false} dialog={false} />);
    act(() => toast.show('saved'));
    expect(lifted()).toBeNull();

    view.rerender(<Layers sheet dialog={false} />);
    expect(lifted()).toBe('true');
    view.rerender(<Layers sheet dialog />);
    expect(lifted()).toBe('true');
    view.rerender(<Layers sheet dialog={false} />); // one layer closes, the other is still open
    expect(lifted()).toBe('true');
    view.rerender(<Layers sheet={false} dialog={false} />);
    expect(lifted()).toBeNull();
  });

  it('pressing the action does not take the focus away from the field that is being typed in', async () => {
    vi.useRealTimers();
    const user = userEvent.setup();
    const run = vi.fn();
    render(
      <>
        <input aria-label="word" />
        <ToastHost />
      </>,
    );
    const field = screen.getByLabelText('word');
    await user.click(field);
    act(() => toast.show('added', { action: { label: S.words.undo, run } }));

    await user.click(screen.getByRole('button', { name: S.words.undo }));
    expect(run).toHaveBeenCalledTimes(1);
    expect(document.activeElement).toBe(field);
  });

  it('a newer toast gets its full time', () => {
    render(<ToastHost />);
    act(() => toast.show('one'));
    act(() => {
      vi.advanceTimersByTime(TOAST_MS - 500);
    });
    act(() => toast.show('two'));
    act(() => {
      vi.advanceTimersByTime(TOAST_MS - 500);
    });
    expect(screen.getByRole('status').textContent).toBe('two');
  });
});

describe('Segmented', () => {
  function Tabs() {
    const [value, setValue] = useState<'one' | 'bulk'>('one');
    return (
      <Segmented
        id="add"
        aria-label="tabs"
        value={value}
        onChange={setValue}
        options={[
          { value: 'one', label: S.add.tabOne },
          { value: 'bulk', label: S.add.tabBulk },
        ]}
      />
    );
  }

  it('is a tablist with one selected tab, switched by click and by the arrow keys', async () => {
    const user = userEvent.setup();
    render(<Tabs />);
    const one = screen.getByRole('tab', { name: S.add.tabOne });
    const bulk = screen.getByRole('tab', { name: S.add.tabBulk });
    expect(screen.getByRole('tablist', { name: 'tabs' })).not.toBeNull();
    expect(one.getAttribute('aria-selected')).toBe('true');
    expect(bulk.getAttribute('aria-selected')).toBe('false');
    expect(one.id).toBe('add-one');
    expect(bulk.getAttribute('aria-controls')).toBe('add-bulk-panel');

    await user.click(bulk);
    expect(bulk.getAttribute('aria-selected')).toBe('true');
    expect(one.tabIndex).toBe(-1);

    await user.keyboard('{ArrowRight}');
    expect(one.getAttribute('aria-selected')).toBe('true');
    expect(document.activeElement).toBe(one);
    await user.keyboard('{ArrowLeft}');
    expect(bulk.getAttribute('aria-selected')).toBe('true');
    expect(document.activeElement).toBe(bulk);
  });
});

describe('TextField and TextArea', () => {
  it('ties the label, the hint and the error to the control', () => {
    const view = render(<TextField label={S.card.foreignLabel} hint="hint" defaultValue="der Hund" />);
    const input = screen.getByLabelText(S.card.foreignLabel) as HTMLInputElement;
    expect(input.type).toBe('text');
    expect(input.getAttribute('aria-describedby')).toBe(screen.getByText('hint').id);
    expect(input.getAttribute('aria-invalid')).toBeNull();

    view.rerender(<TextField label={S.card.foreignLabel} hint="hint" error={S.card.fieldError.empty_side} defaultValue="" />);
    expect(input.getAttribute('aria-invalid')).toBe('true');
    expect(screen.getByRole('alert').textContent).toBe(S.card.fieldError.empty_side);
    expect(screen.queryByText('hint')).toBeNull();
    expect(input.getAttribute('aria-describedby')).toBe(screen.getByRole('alert').id);
  });

  it('TextArea is the same field, multi-line', () => {
    render(<TextArea label={S.add.bulkLabel} rows={8} maxLength={20_000} placeholder={S.add.bulkPlaceholder} hint={S.add.bulkHint} />);
    const area = screen.getByLabelText(S.add.bulkLabel) as HTMLTextAreaElement;
    expect(area.tagName).toBe('TEXTAREA');
    expect(area.rows).toBe(8);
    expect(area.maxLength).toBe(20_000);
    expect(screen.getByText(S.add.bulkHint)).not.toBeNull();
  });
});

describe('Button', () => {
  it('is a plain button by default; busy disables it', async () => {
    const user = userEvent.setup();
    const onClick = vi.fn();
    const view = render(<Button onClick={onClick}>go</Button>);
    const button = screen.getByRole('button', { name: 'go' }) as HTMLButtonElement;
    expect(button.type).toBe('button');
    await user.click(button);
    expect(onClick).toHaveBeenCalledTimes(1);

    view.rerender(
      <Button busy onClick={onClick}>
        go
      </Button>,
    );
    expect(button.disabled).toBe(true);
    expect(button.getAttribute('aria-busy')).toBe('true');
    await user.click(button);
    expect(onClick).toHaveBeenCalledTimes(1);
  });

  it('keepFocus leaves the focus where it was', async () => {
    const user = userEvent.setup();
    render(
      <>
        <input aria-label="field" />
        <Button keepFocus>stay</Button>
        <Button>take</Button>
      </>,
    );
    const input = screen.getByLabelText('field');
    input.focus();
    await user.click(screen.getByRole('button', { name: 'stay' }));
    expect(document.activeElement).toBe(input);
    await user.click(screen.getByRole('button', { name: 'take' }));
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'take' }));
  });

  it('ButtonLink is a link', () => {
    render(
      <ButtonLink variant="primary" href="https://t.me/words_bot?start=web" target="_blank" rel="noopener noreferrer">
        {S.landing.openBot}
      </ButtonLink>,
    );
    const link = screen.getByRole('link', { name: S.landing.openBot }) as HTMLAnchorElement;
    expect(link.href).toBe('https://t.me/words_bot?start=web');
    expect(link.target).toBe('_blank');
  });
});

describe('states', () => {
  it('EmptyState: a title, a sentence and an action', () => {
    render(<EmptyState title={S.words.emptyTitle} body={S.words.emptyBody} action={<Button variant="primary">{S.words.emptyAction}</Button>} />);
    expect(screen.getByRole('heading', { name: S.words.emptyTitle })).not.toBeNull();
    // the sentence quotes the separator «---», which is kept on one line (lib/dashes): several nodes, the same text
    const body = screen.getByRole('heading', { name: S.words.emptyTitle }).nextElementSibling as HTMLElement;
    expect(body.textContent).toBe(S.words.emptyBody);
    expect(body.querySelector('span')?.textContent).toBe('---');
    expect(body.querySelector('span')?.style.whiteSpace).toBe('nowrap');
    expect(screen.getByRole('button', { name: S.words.emptyAction })).not.toBeNull();
  });

  it('ErrorState words the error and offers the retry', async () => {
    const user = userEvent.setup();
    const onAction = vi.fn();
    const view = render(<ErrorState error={new ApiError(0, 'network', 'x')} onAction={onAction} />);
    expect(screen.getByRole('alert').textContent).toContain(S.errors.network);
    await user.click(screen.getByRole('button', { name: S.common.retry }));
    expect(onAction).toHaveBeenCalledTimes(1);

    view.rerender(<ErrorState error={new ApiError(500, 'internal', 'x')} />);
    expect(screen.getByText(S.errors.loadFailed)).not.toBeNull();
    expect(screen.queryByRole('button')).toBeNull();

    view.rerender(<ErrorState message={S.errors.sessionExpiredTelegram} actionLabel={S.common.close} onAction={onAction} />);
    expect(screen.getByText(S.errors.sessionExpiredTelegram)).not.toBeNull();
    expect(screen.getByRole('button', { name: S.common.close })).not.toBeNull();
  });

  it('SkeletonGroup announces loading; the blocks themselves are hidden from assistive technology', () => {
    render(
      <SkeletonGroup>
        <Skeleton width={120} height={12} />
      </SkeletonGroup>,
    );
    const group = screen.getByRole('status');
    expect(group.getAttribute('aria-busy')).toBe('true');
    expect(group.textContent).toBe(S.common.loading);
    expect(group.querySelector('[aria-hidden="true"]')).not.toBeNull();
  });

  it('LevelMeter draws five dots, `box` of them filled, and leaves the wording to the caller', () => {
    const view = render(<LevelMeter box={3} />);
    const meter = view.container.firstElementChild as HTMLElement;
    expect(meter.getAttribute('aria-hidden')).toBe('true');
    expect(meter.children).toHaveLength(5);
    const filled = [...meter.children].filter((dot) => dot.className.split(' ').length > 1);
    expect(filled).toHaveLength(3);
  });
});
