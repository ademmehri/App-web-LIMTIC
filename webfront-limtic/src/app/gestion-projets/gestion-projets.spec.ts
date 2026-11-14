import { ComponentFixture, TestBed } from '@angular/core/testing';

import { GestionProjets } from './gestion-projets';

describe('GestionProjets', () => {
  let component: GestionProjets;
  let fixture: ComponentFixture<GestionProjets>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [GestionProjets],
    }).compileComponents();

    fixture = TestBed.createComponent(GestionProjets);
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
