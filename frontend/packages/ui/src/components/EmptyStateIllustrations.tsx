import EmptyInstancesSvg from '@/assets/illustrations/empty-instances.svg';
import EmptySshKeysSvg from '@/assets/illustrations/empty-ssh-keys.svg';
import EmptyGenericSvg from '@/assets/illustrations/empty-generic.svg';
import type { SVGAttributes } from 'react';

export function EmptyInstances(props: SVGAttributes<SVGSVGElement>) {
  return <EmptyInstancesSvg width="120" height="120" {...props} />;
}

export function EmptySshKeys(props: SVGAttributes<SVGSVGElement>) {
  return <EmptySshKeysSvg width="120" height="120" {...props} />;
}

export function EmptyGeneric(props: SVGAttributes<SVGSVGElement>) {
  return <EmptyGenericSvg width="120" height="120" {...props} />;
}