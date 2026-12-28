import { Component, input } from '@angular/core';
import { RouterLink, RouterLinkActive } from '@angular/router';
import { Logo } from '../../shared/logo/logo';

export interface NavItem {
  path: string;
  label: string;
  /** SVG path data on a 24 by 24 grid, drawn as an outline. */
  icon: string;
}

/** Projected content goes in the footer: at the bottom, or top right on a phone. */
@Component({
  selector: 'app-sidebar',
  imports: [Logo, RouterLink, RouterLinkActive],
  templateUrl: './sidebar.html',
  styleUrl: './sidebar.scss',
})
export class Sidebar {
  readonly items = input.required<NavItem[]>();
}
