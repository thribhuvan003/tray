export default function Loading() {
  return (
    <div className="boot" role="status">
      <p>Loading Tray</p>
      <style>{`
        .boot {
          min-height: 100vh;
          display: grid;
          place-items: center;
          padding: 24px;
          background: #0a4a5e;
          color: #f6faf8;
          font: 600 20px/1.4 system-ui, sans-serif;
        }
        .boot p {
          margin: 0;
        }
      `}</style>
    </div>
  );
}
