import { Component } from '@angular/core';

@Component({
  selector: 'app-logo',
  template: `
    <svg viewBox="0 0 64 64" aria-hidden="true">
      <path class="shape" d="M6 11a7 7 0 0 1 7-7h19a28 28 0 0 1 0 56H13a7 7 0 0 1-7-7z" />
      <path class="cross" d="M26 17h10v10h10v10H36v10H26V37H16V27h10z" />
    </svg>
    <span>Doctor<i>+</i></span>
  `,
  styles: `
    :host {
      display: flex;
      align-items: center;
      gap: 10px;
      font-size: 25px;
      font-weight: 800;
      letter-spacing: -0.04em;
    }
    svg {
      width: 1.45em;
      height: 1.45em;
      flex: none;
    }
    .shape {
      fill: var(--logo-shape, var(--act));
    }
    .cross {
      fill: var(--coral);
    }
    i {
      font-style: normal;
      color: var(--coral);
    }
  `,
})
export class Logo {}
