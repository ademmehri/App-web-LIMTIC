import { ComponentFixture, TestBed } from '@angular/core/testing';

import { GestionHome } from './gestion-home';

describe('GestionHome', () => {
  let component: GestionHome;
  let fixture: ComponentFixture<GestionHome>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [GestionHome],
    }).compileComponents();

    fixture = TestBed.createComponent(GestionHome);
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
