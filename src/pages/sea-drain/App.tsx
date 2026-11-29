import { useModel } from '../../lib/use-model';
import { Attribution } from './components/Attribution';
import { Hud } from './components/Hud';
import { LoadingOverlay } from './components/LoadingOverlay';
import { ControlPanel } from './components/ControlPanel';
import { SourcePanel } from './components/SourcePanel';
import { AppModel } from './lib/app-model';

export default function App() {
	const model = useModel(() => new AppModel());

	return (
		<div className="fixed inset-0">
			<canvas
				ref={model.setCanvas}
				className="absolute inset-0 block size-full"
				aria-label="実標高データの地形ビュー"
			/>
			<Hud model={model} />
			<ControlPanel model={model} />
			<SourcePanel model={model} />
			<Attribution model={model} />
			<LoadingOverlay model={model} />
		</div>
	);
}
