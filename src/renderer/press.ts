/** Clicks an element the way a mouse does (Claude's menus open on pointerdown, so a bare .click() isn't enough). */
export function press(el: HTMLElement) {
  const pointer = (type: string, buttons: number) =>
    el.dispatchEvent(new PointerEvent(type, { bubbles: true, cancelable: true, button: 0, buttons, pointerType: 'mouse', isPrimary: true, pointerId: 1 }));
  const mouse = (type: string, buttons: number) => el.dispatchEvent(new MouseEvent(type, { bubbles: true, cancelable: true, button: 0, buttons }));
  pointer('pointerdown', 1);
  mouse('mousedown', 1);
  pointer('pointerup', 0);
  mouse('mouseup', 0);
  mouse('click', 0);
}
