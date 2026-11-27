import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute } from '@angular/router';

import { AuthService } from '../../core/services';
import { NavService } from '../../core/services/nav.service';
import { LoginComponent } from './login.component';
import { beforeEach, describe, expect, it, vi } from 'vitest';

describe('LoginComponent', () => {
  let component: LoginComponent;
  let fixture: ComponentFixture<LoginComponent>;
  let queryParams: Record<string, string>;
  let setRedirectUrl: ReturnType<typeof vi.fn>;

  beforeEach(async () => {
    queryParams = {};
    setRedirectUrl = vi.fn();

    await TestBed.configureTestingModule({
      imports: [LoginComponent],
      providers: [
        {
          provide: ActivatedRoute,
          useValue: { snapshot: { queryParams } }
        },
        {
          provide: AuthService,
          useValue: {
            setRedirectUrl,
            login: vi.fn().mockResolvedValue({}),
            sendLoginOtp: vi.fn().mockResolvedValue({}),
            context: {
              user: () => ({ roles: [] }),
              role: () => ({ key: 'user' })
            }
          }
        },
        {
          provide: NavService,
          useValue: { goto: vi.fn() }
        }
      ]
    }).compileComponents();

    fixture = TestBed.createComponent(LoginComponent);
    component = fixture.componentInstance;
    component.options = { steps: [{ code: 'user', identityTypes: [] }] };
  });

  it('should create', () => {
    fixture.detectChanges();

    expect(component).toBeTruthy();
  });

  it('uses the configured redirect URL when login has no requested destination', () => {
    component.options = {
      steps: [{ code: 'user', identityTypes: [] }],
      redirectUrl: '/dashboard'
    };

    fixture.detectChanges();

    expect(setRedirectUrl).toHaveBeenLastCalledWith('/dashboard');
  });

  it('prioritizes the requested destination over the configured redirect URL', () => {
    queryParams['redirect'] = '/requested-page';
    component.options = {
      steps: [{ code: 'user', identityTypes: [] }],
      redirectUrl: '/dashboard'
    };

    fixture.detectChanges();

    expect(setRedirectUrl).toHaveBeenLastCalledWith('/requested-page');
  });

  it('should initialize the login step and move through the steps', () => {
    component.options = {
      steps: [
        { code: 'user', label: 'Sign In', identityTypes: [] },
        { code: 'credentials', label: 'Credentials', methods: [] },
        { code: 'roles', label: 'Choose a role' }
      ]
    };

    fixture.detectChanges();

    expect(component.currentStep.code).toBe('user');
    expect(component.steps.length).toBe(3);

    component.selectStep('credentials');
    expect(component.currentStep.code).toBe('credentials');

    component.selectStep('roles');
    expect(component.currentStep.code).toBe('roles');
  });
});
