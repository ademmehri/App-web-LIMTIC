import { ComponentFixture, TestBed } from '@angular/core/testing';

import { MesPublications } from './mes-publications';

describe('MesPublications', () => {
  let component: MesPublications;
  let fixture: ComponentFixture<MesPublications>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [MesPublications],
    }).compileComponents();

    fixture = TestBed.createComponent(MesPublications);
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
