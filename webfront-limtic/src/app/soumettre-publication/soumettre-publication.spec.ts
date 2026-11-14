import { ComponentFixture, TestBed } from '@angular/core/testing';

import { SoumettrePublication } from './soumettre-publication';

describe('SoumettrePublication', () => {
  let component: SoumettrePublication;
  let fixture: ComponentFixture<SoumettrePublication>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [SoumettrePublication],
    }).compileComponents();

    fixture = TestBed.createComponent(SoumettrePublication);
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
